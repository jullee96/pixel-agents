import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AgentRuntime } from '../src/agentRuntime.js';
import { createAgentState } from '../src/agentState.js';
import { AgentStateStore } from '../src/agentStateStore.js';
import { chatMessagesFromJsonl } from '../src/chatTranscript.js';
import { TOOL_DONE_DELAY_MS } from '../src/constants.js';
import { claudeProvider } from '../src/providers/hook/claude/claude.js';
import {
  codexProvider,
  formatToolStatus,
  latestCodexUsage,
  parseTranscriptLine,
  recentSessions,
} from '../src/providers/hook/codex/codex.js';
import {
  areCodexHooksInstalled,
  codexHooksPath,
  installCodexHooks,
  uninstallCodexHooks,
} from '../src/providers/hook/codex/codexHooks.js';
import { processTranscriptLine, setLineProviders } from '../src/transcriptParser.js';

// Records as Codex CLI writes them to rollout-*.jsonl.
const line = (type: string, payload: Record<string, unknown>) =>
  JSON.stringify({ timestamp: '2026-11-27T01:00:00.000Z', type, payload });
const taskStarted = line('event_msg', { type: 'task_started', turn_id: 't1' });
const userMessage = line('event_msg', { type: 'user_message', message: 'run the tests' });
const execCall = line('response_item', {
  type: 'function_call',
  name: 'exec_command',
  arguments: JSON.stringify({ cmd: 'npm test', workdir: '/w' }),
  call_id: 'call_1',
});
const execOutput = line('response_item', {
  type: 'function_call_output',
  call_id: 'call_1',
  output: 'Exit code: 0\nOutput:\nok',
});
const patchCall = line('response_item', {
  type: 'custom_tool_call',
  name: 'apply_patch',
  input: '*** Begin Patch\n*** Update File: src/app.ts\n@@\n-a\n+b\n*** End Patch',
  call_id: 'call_2',
  status: 'completed',
});
const taskComplete = line('event_msg', { type: 'task_complete', last_agent_message: 'done' });

describe('codex hook events', () => {
  it('normalizes only the events it installs', () => {
    expect(
      codexProvider.normalizeHookEvent({ hook_event_name: 'PermissionRequest', session_id: 's1' }),
    ).toEqual({ sessionId: 's1', event: { kind: 'permissionRequest' } });
    expect(
      codexProvider.normalizeHookEvent({
        hook_event_name: 'SessionEnd',
        session_id: 's1',
        reason: 'other',
      }),
    ).toEqual({ sessionId: 's1', event: { kind: 'sessionEnd', reason: 'other' } });
    expect(
      codexProvider.normalizeHookEvent({ hook_event_name: 'PreToolUse', session_id: 's1' }),
    ).toBeNull();
    expect(codexProvider.normalizeHookEvent({ hook_event_name: 'PermissionRequest' })).toBeNull();
  });
});

describe('codex rollout lines', () => {
  it('reads tools by call id and turns from event messages', () => {
    expect(parseTranscriptLine(taskStarted)).toEqual({ kind: 'turnStart' });
    expect(parseTranscriptLine(userMessage)).toEqual({ kind: 'turnStart' });
    expect(parseTranscriptLine(execCall)).toEqual({
      kind: 'toolStart',
      toolId: 'call_1',
      toolName: 'exec_command',
      input: { cmd: 'npm test', workdir: '/w' },
    });
    expect(parseTranscriptLine(patchCall)).toMatchObject({
      kind: 'toolStart',
      toolId: 'call_2',
      toolName: 'apply_patch',
    });
    expect(parseTranscriptLine(execOutput)).toEqual({ kind: 'toolEnd', toolId: 'call_1' });
    expect(parseTranscriptLine(taskComplete)).toEqual({ kind: 'turnEnd' });
    expect(
      parseTranscriptLine(line('event_msg', { type: 'turn_aborted', reason: 'interrupted' })),
    ).toEqual({ kind: 'turnEnd', awaitingInput: true });
    expect(parseTranscriptLine(line('session_meta', { id: 'x', cwd: '/w' }))).toBeNull();
    expect(parseTranscriptLine('not json')).toBeNull();
  });

  it('says what a tool is doing', () => {
    expect(formatToolStatus('shell', { command: ['bash', '-lc', 'cd /w && npm test'] })).toBe(
      'Running: npm test',
    );
    expect(formatToolStatus('exec_command', { cmd: 'ls -la' })).toBe('Running: ls -la');
    expect(formatToolStatus('apply_patch', parseInput(patchCall))).toBe('Editing app.ts');
    expect(formatToolStatus('update_plan', {})).toBe('Planning');
    expect(formatToolStatus('mcp__docs__search', {})).toBe('Using mcp__docs__search');
  });

  it('drives the character: active, tool start/done, waiting once', () => {
    vi.useFakeTimers();
    try {
      setLineProviders([codexProvider]);
      const store = new AgentStateStore();
      store.set(
        1,
        createAgentState({
          id: 1,
          sessionId: 's1',
          isExternal: false,
          projectDir: '/w',
          jsonlFile: '/w/rollout.jsonl',
          providerId: 'codex',
        }),
      );
      const sent: Array<Record<string, unknown>> = [];
      store.on('broadcast', (m) => sent.push(m as Record<string, unknown>));
      const read = (l: string) => processTranscriptLine(1, l, store, new Map(), new Map());

      read(taskStarted);
      expect(sent.at(-1)).toMatchObject({ type: 'agentStatus', status: 'active' });
      read(execCall);
      expect(sent.at(-1)).toMatchObject({
        type: 'agentToolStart',
        toolId: 'call_1',
        status: 'Running: npm test',
        toolName: 'exec_command',
      });
      store.get(1)!.permissionSent = true; // a PermissionRequest hook put the bubble up
      read(execOutput);
      expect(sent.at(-1)).toMatchObject({ type: 'agentToolPermissionClear' });
      vi.advanceTimersByTime(TOOL_DONE_DELAY_MS);
      expect(sent.at(-1)).toMatchObject({ type: 'agentToolDone', toolId: 'call_1' });
      read(taskComplete);
      read(taskComplete);
      expect(sent.filter((m) => m.type === 'agentStatus' && m.status === 'waiting')).toHaveLength(
        1,
      );
      expect(store.get(1)!.isWaiting).toBe(true);
    } finally {
      setLineProviders([]);
      vi.useRealTimers();
    }
  });
});

describe('codex chat rows', () => {
  it('shows prompts, replies, reasoning and tool calls with their output', () => {
    const text = [
      line('session_meta', { id: 's1', cwd: '/w' }),
      line('response_item', {
        type: 'message',
        role: 'user',
        content: [{ type: 'input_text', text: '<environment_context>…</environment_context>' }],
      }),
      userMessage,
      line('response_item', {
        type: 'reasoning',
        summary: [{ type: 'summary_text', text: 'Checking the test script' }],
      }),
      execCall,
      execOutput,
      line('response_item', {
        type: 'message',
        role: 'assistant',
        content: [{ type: 'output_text', text: 'All tests pass.' }],
      }),
    ].join('\n');
    expect(chatMessagesFromJsonl(text)).toEqual([
      { role: 'user', text: 'run the tests', timestamp: '2026-11-27T01:00:00.000Z' },
      { role: 'thinking', text: 'Checking the test script' },
      {
        role: 'tool',
        text: 'Running: npm test',
        tool: { name: 'exec_command', input: 'npm test', output: 'Exit code: 0\nOutput:\nok' },
      },
      { role: 'assistant', text: 'All tests pass.', timestamp: '2026-11-27T01:00:00.000Z' },
    ]);
  });
});

describe('codex sessions and hooks.json', () => {
  let codexHome: string;
  const savedCodexHome = process.env.CODEX_HOME;

  beforeEach(() => {
    codexHome = fs.mkdtempSync(path.join(os.tmpdir(), 'pxl-codex-'));
    process.env.CODEX_HOME = codexHome;
  });
  afterEach(() => {
    if (savedCodexHome === undefined) delete process.env.CODEX_HOME;
    else process.env.CODEX_HOME = savedCodexHome;
  });

  /** A rollout file in today's session folder, as Codex files it. */
  function writeRollout(id: string, cwd: string, source: unknown = 'cli'): string {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const dir = path.join(
      codexHome,
      'sessions',
      String(d.getFullYear()),
      pad(d.getMonth() + 1),
      pad(d.getDate()),
    );
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `rollout-2026-11-27T10-00-00-${id}.jsonl`);
    const meta = { id, timestamp: new Date().toISOString(), cwd, source };
    fs.writeFileSync(file, line('session_meta', meta) + '\n' + taskStarted + '\n');
    return file;
  }

  it('finds recent sessions by their session_meta, not sub-agent ones', () => {
    const file = writeRollout('s-main', '/work/app');
    writeRollout('s-guardian', '/work/app', { subagent: { other: 'guardian' } });
    const found = recentSessions(60_000);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ sessionId: 's-main', cwd: '/work/app', transcriptPath: file });
  });

  it("reads Codex's plan usage from its newest token_count, windows by length", () => {
    expect(latestCodexUsage()).toBeNull();
    const file = writeRollout('s-usage', '/work/app');
    const tokenCount = (used: number) =>
      JSON.stringify({
        type: 'event_msg',
        payload: {
          type: 'token_count',
          rate_limits: {
            primary: { used_percent: 50, window_minutes: 10080, resets_at: 2000 },
            secondary: { used_percent: used, window_minutes: 300, resets_at: 1000 },
          },
        },
      });
    fs.appendFileSync(file, tokenCount(12) + '\n' + tokenCount(34) + '\n');
    expect(latestCodexUsage()).toEqual({
      fiveHour: { usedPercentage: 34, resetsAt: 1000 },
      sevenDay: { usedPercentage: 50, resetsAt: 2000 },
    });
  });

  it("gives a launched agent its folder's new session; adopts others only with Watch All", () => {
    const store = new AgentStateStore();
    const runtime = new AgentRuntime(store, claudeProvider, [codexProvider]);
    try {
      const appDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pxl-codex-app-'));
      store.set(
        1,
        createAgentState({
          id: 1,
          sessionId: 'launch-uuid',
          isExternal: false,
          projectDir: appDir,
          jsonlFile: '',
          providerId: 'codex',
          sessionSince: Date.now() - 1000,
        }),
      );
      store.nextAgentId.current = 2;
      const mine = writeRollout('s-mine', appDir);
      const elsewhere = writeRollout('s-elsewhere', '/somewhere/else');

      runtime.claimRecentSessions();
      expect(store.get(1)).toMatchObject({ sessionId: 's-mine', jsonlFile: mine });
      expect(store.size).toBe(1); // /somewhere/else is no Directory, Watch All is off

      runtime.watchAllSessions.current = true;
      runtime.claimRecentSessions();
      const adopted = store.get(2);
      expect(adopted).toMatchObject({
        sessionId: 's-elsewhere',
        jsonlFile: elsewhere,
        isExternal: true,
        providerId: 'codex',
      });
    } finally {
      runtime.dispose();
    }
  });

  it('merges our hooks into hooks.json, keeping the user hooks, with one backup', () => {
    const userHook = {
      hooks: [{ type: 'command', command: '/bin/sh /opt/other.sh', timeout: 10 }],
    };
    const original = { hooks: { PermissionRequest: [userHook], Stop: [userHook] } };
    const file = codexHooksPath();
    fs.writeFileSync(file, JSON.stringify(original, null, 2));

    installCodexHooks();
    const installed = JSON.parse(fs.readFileSync(file, 'utf-8'));
    expect(installed.hooks.Stop).toEqual([userHook]);
    expect(installed.hooks.PermissionRequest[0]).toEqual(userHook);
    expect(installed.hooks.PermissionRequest[1].hooks[0].command).toMatch(
      /\/\.pixel-agents\/hooks\/claude-hook\.js" codex$/,
    );
    expect(installed.hooks.SessionEnd).toHaveLength(1);
    expect(areCodexHooksInstalled()).toBe(true);
    expect(JSON.parse(fs.readFileSync(file + '.pixel-agents.backup', 'utf-8'))).toEqual(original);

    // Idempotent: a second install changes nothing.
    const once = fs.readFileSync(file, 'utf-8');
    installCodexHooks();
    expect(fs.readFileSync(file, 'utf-8')).toBe(once);

    uninstallCodexHooks();
    expect(JSON.parse(fs.readFileSync(file, 'utf-8'))).toEqual(original);
    expect(areCodexHooksInstalled()).toBe(false);
  });

  it('backs up an empty hooks.json, but never a file holding only our hooks', () => {
    const file = codexHooksPath();
    fs.writeFileSync(file, '{\n  "hooks": {}\n}');
    installCodexHooks();
    expect(fs.readFileSync(file + '.pixel-agents.backup', 'utf-8')).toBe('{\n  "hooks": {}\n}');

    fs.rmSync(file);
    fs.rmSync(file + '.pixel-agents.backup');
    installCodexHooks(); // creates the file: nothing of the user's to save
    uninstallCodexHooks(); // replaces our own output: still nothing of theirs
    expect(fs.existsSync(file + '.pixel-agents.backup')).toBe(false);
    expect(JSON.parse(fs.readFileSync(file, 'utf-8'))).toEqual({ hooks: {} });
  });

  it('never writes over a hooks.json it cannot parse', () => {
    const file = codexHooksPath();
    fs.writeFileSync(file, '{ not json');
    expect(() => installCodexHooks()).toThrow(/Couldn't parse/);
    expect(fs.readFileSync(file, 'utf-8')).toBe('{ not json');
  });
});

function parseInput(record: string): Record<string, unknown> {
  const event = parseTranscriptLine(record);
  return event?.kind === 'toolStart' ? (event.input as Record<string, unknown>) : {};
}
