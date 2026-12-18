/**
 * OpenAI Codex CLI as a HookProvider. Codex names its own sessions (no
 * --session-id) and files them by date, `$CODEX_HOME/sessions/YYYY/MM/DD/
 * rollout-<time>-<id>.jsonl`, so the office reads them through
 * parseTranscriptLine and finds them through recentSessions. Its hooks carry
 * only what the transcript can't show (codexHooks.ts).
 */

import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

import { isRecord } from '../../../../../core/src/isRecord.js';
import type { AgentEvent, HookProvider, ReportedUsage } from '../../../../../core/src/provider.js';
import { BASH_COMMAND_DISPLAY_MAX_LENGTH } from '../../../constants.js';
import { SETTINGS_BACKUP_SUFFIX } from '../claude/constants.js';
import {
  areCodexHooksInstalled,
  CODEX_HOOK_EVENTS,
  codexHome,
  codexHooksPath,
  installCodexHooks,
  uninstallCodexHooks,
} from './codexHooks.js';

/** The longest first line (session_meta) read to learn a session's folder. */
const SESSION_META_MAX_BYTES = 1024 * 1024;
const DAY_MS = 86_400_000;

// ── Tool status ──

const SHELL_TOOLS = new Set([
  'shell',
  'shell_command',
  'local_shell',
  'container.exec',
  'exec_command',
]);

/** A shell call's command line: `["bash", "-lc", "<script>"]` is the script. */
function commandLine(raw: unknown): string {
  if (typeof raw === 'string') return raw;
  if (!Array.isArray(raw)) return '';
  const argv = raw.map(String);
  if (argv.length >= 3 && /(^|\/)(ba|z)?sh$/.test(argv[0]) && /^-l?c$/.test(argv[1])) {
    return argv[2];
  }
  return argv.join(' ');
}

export function formatToolStatus(toolName: string, input?: unknown): string {
  const inp = isRecord(input) ? input : {};
  if (SHELL_TOOLS.has(toolName)) {
    // Its leading `cd …` steps say where, not what.
    const cmd = commandLine(inp.cmd ?? inp.command).replace(/^(\s*cd\s+\S+\s*(&&|;)\s*)+/, '');
    const shown =
      cmd.length > BASH_COMMAND_DISPLAY_MAX_LENGTH
        ? cmd.slice(0, BASH_COMMAND_DISPLAY_MAX_LENGTH) + '…'
        : cmd;
    return `Running: ${shown}`;
  }
  switch (toolName) {
    case 'write_stdin':
      return 'Running command';
    case 'apply_patch': {
      const patch = typeof inp.input === 'string' ? inp.input : '';
      const file = /\*\*\* (?:Update|Add|Delete) File: (.+)/.exec(patch)?.[1]?.trim();
      return file ? `Editing ${path.basename(file)}` : 'Editing files';
    }
    case 'update_plan':
      return 'Planning';
    case 'view_image':
      return typeof inp.path === 'string' ? `Viewing ${path.basename(inp.path)}` : 'Viewing image';
    case 'web_search':
      return 'Searching the web';
    case 'request_user_input':
      return 'Waiting for your answer';
    case 'exec':
      return 'Running script';
    default:
      return `Using ${toolName}`;
  }
}

// ── Transcript ──

function parseArguments(args: unknown): Record<string, unknown> {
  if (isRecord(args)) return args;
  if (typeof args !== 'string') return {};
  try {
    const parsed: unknown = JSON.parse(args);
    return isRecord(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

/** One rollout line as an AgentEvent: response items start and end tools
 *  (by call_id), and the turn's event messages start and end turns. */
export function parseTranscriptLine(line: string): AgentEvent | null {
  let rec: unknown;
  try {
    rec = JSON.parse(line);
  } catch {
    return null;
  }
  if (!isRecord(rec) || !isRecord(rec.payload)) return null;
  const p = rec.payload;
  const toolId = typeof p.call_id === 'string' ? p.call_id : '';
  const name = typeof p.name === 'string' ? p.name : '';
  if (rec.type === 'response_item') {
    switch (p.type) {
      case 'function_call':
        return toolId
          ? { kind: 'toolStart', toolId, toolName: name, input: parseArguments(p.arguments) }
          : null;
      case 'custom_tool_call':
        return toolId
          ? { kind: 'toolStart', toolId, toolName: name, input: { input: p.input } }
          : null;
      case 'local_shell_call': {
        const action = isRecord(p.action) ? p.action : {};
        return toolId
          ? { kind: 'toolStart', toolId, toolName: 'shell', input: { command: action.command } }
          : null;
      }
      case 'function_call_output':
      case 'custom_tool_call_output':
        return toolId ? { kind: 'toolEnd', toolId } : null;
    }
    return null;
  }
  if (rec.type === 'event_msg') {
    switch (p.type) {
      case 'task_started':
      case 'user_message':
        return { kind: 'turnStart' };
      case 'task_complete':
        return { kind: 'turnEnd' };
      case 'turn_aborted':
        // Interrupted: it stopped where it was, and waits on the user.
        return { kind: 'turnEnd', awaitingInput: true };
    }
  }
  return null;
}

// ── Sessions ──

type SessionMeta = { sessionId: string; cwd: string; startedAt: number };

/** session_meta per rollout file. It is the file's first line and never
 *  changes, so each file is read once (null: not a session we show). */
const sessionMetaCache = new Map<string, SessionMeta | null>();

/** A file's complete first line ('' past SESSION_META_MAX_BYTES), or
 *  undefined while it is still being written. */
function firstLine(file: string): string | undefined {
  let fd: number;
  try {
    fd = fs.openSync(file, 'r');
  } catch {
    return undefined;
  }
  try {
    const buf = Buffer.alloc(SESSION_META_MAX_BYTES);
    const n = fs.readSync(fd, buf, 0, buf.length, 0);
    const end = buf.subarray(0, n).indexOf(0x0a);
    if (end < 0) return n === buf.length ? '' : undefined;
    return buf.toString('utf8', 0, end);
  } finally {
    fs.closeSync(fd);
  }
}

function sessionMeta(file: string): SessionMeta | null {
  const cached = sessionMetaCache.get(file);
  if (cached !== undefined) return cached;
  const line = firstLine(file);
  if (line === undefined) return null;
  let meta: SessionMeta | null = null;
  try {
    const rec: unknown = JSON.parse(line);
    const p = isRecord(rec) ? rec.payload : undefined;
    // A sub-agent's session (source { subagent: … }, e.g. an approval
    // reviewer) belongs to its parent's, not to an agent of its own.
    if (
      isRecord(rec) &&
      rec.type === 'session_meta' &&
      isRecord(p) &&
      typeof p.id === 'string' &&
      typeof p.cwd === 'string' &&
      !isRecord(p.source)
    ) {
      const startedAt = Date.parse(String(p.timestamp ?? rec.timestamp));
      meta = { sessionId: p.id, cwd: p.cwd, startedAt: Number.isNaN(startedAt) ? 0 : startedAt };
    }
  } catch {
    // not JSON: not a session
  }
  sessionMetaCache.set(file, meta);
  return meta;
}

/** Today's and yesterday's session folders, by the local date Codex files under.
 *  ponytail: a session started two days before it last wrote is missed; walk
 *  further back if long-running sessions go unseen. */
function recentDayDirs(): string[] {
  const root = path.join(codexHome(), 'sessions');
  return [0, 1].map((daysAgo) => {
    const d = new Date(Date.now() - daysAgo * DAY_MS);
    const pad = (n: number) => String(n).padStart(2, '0');
    return path.join(root, String(d.getFullYear()), pad(d.getMonth() + 1), pad(d.getDate()));
  });
}

export function recentSessions(maxAgeMs: number): Array<SessionMeta & { transcriptPath: string }> {
  const now = Date.now();
  const out: Array<SessionMeta & { transcriptPath: string }> = [];
  for (const dir of recentDayDirs()) {
    let names: string[];
    try {
      names = fs.readdirSync(dir);
    } catch {
      continue;
    }
    for (const name of names) {
      if (!name.startsWith('rollout-') || !name.endsWith('.jsonl')) continue;
      const transcriptPath = path.join(dir, name);
      try {
        if (now - fs.statSync(transcriptPath).mtimeMs > maxAgeMs) continue;
      } catch {
        continue;
      }
      const meta = sessionMeta(transcriptPath);
      if (meta) out.push({ ...meta, transcriptPath });
    }
  }
  return out;
}

const USAGE_TAIL_BYTES = 256 * 1024;

/** Fork: Codex's plan limits as its newest rollouts last recorded them. Its token_count
 *  events carry rate_limits, whose windows are told apart by length (300 min, a week).
 *  ponytail: only the last 256 KB of each rollout; a longer tool output there hides it. */
export function latestCodexUsage(): ReportedUsage | null {
  const files = recentDayDirs()
    .flatMap((dir) => {
      try {
        return fs
          .readdirSync(dir)
          .filter((n) => n.startsWith('rollout-') && n.endsWith('.jsonl'))
          .map((n) => {
            const file = path.join(dir, n);
            return { file, mtime: fs.statSync(file).mtimeMs };
          });
      } catch {
        return [];
      }
    })
    .sort((a, b) => b.mtime - a.mtime);
  for (const { file } of files.slice(0, 5)) {
    let text: string;
    try {
      const fd = fs.openSync(file, 'r');
      try {
        const size = fs.fstatSync(fd).size;
        const buf = Buffer.alloc(Math.min(size, USAGE_TAIL_BYTES));
        fs.readSync(fd, buf, 0, buf.length, size - buf.length);
        text = buf.toString('utf-8');
      } finally {
        fs.closeSync(fd);
      }
    } catch {
      continue;
    }
    for (const line of text.split('\n').reverse()) {
      if (!line.includes('"rate_limits"')) continue;
      let limits: unknown;
      try {
        limits = (JSON.parse(line) as { payload?: { rate_limits?: unknown } }).payload?.rate_limits;
      } catch {
        continue;
      }
      if (!isRecord(limits)) continue;
      const usage: ReportedUsage = {};
      for (const w of [limits.primary, limits.secondary]) {
        if (!isRecord(w) || typeof w.used_percent !== 'number') continue;
        if (typeof w.resets_at !== 'number') continue;
        const window = { usedPercentage: w.used_percent, resetsAt: w.resets_at };
        if (w.window_minutes === 300) usage.fiveHour = window;
        else if (w.window_minutes === 10080) usage.sevenDay = window;
      }
      if (usage.fiveHour || usage.sevenDay) return usage;
    }
  }
  return null;
}

// ── Hooks ──

function normalizeHookEvent(
  raw: Record<string, unknown>,
): { sessionId: string; event: AgentEvent } | null {
  const sessionId = raw.session_id;
  if (typeof sessionId !== 'string') return null;
  switch (raw.hook_event_name) {
    case 'PermissionRequest':
      return { sessionId, event: { kind: 'permissionRequest' } };
    case 'SessionEnd':
      return {
        sessionId,
        event: {
          kind: 'sessionEnd',
          reason: typeof raw.reason === 'string' ? raw.reason : undefined,
        },
      };
    default:
      return null;
  }
}

function consentDisclosure(): { headline: string; disclosure: string } {
  const file = codexHooksPath().replace(os.homedir(), '~');
  return {
    headline: 'Codex hooks, too?',
    disclosure: [
      `To show when Codex waits for your approval, Pixel Agents adds hooks for ` +
        `${CODEX_HOOK_EVENTS.length} Codex events (${CODEX_HOOK_EVENTS.join(', ')}) to ${file}. ` +
        `Your existing hooks are kept, and a one-time backup is saved as hooks.json${SETTINGS_BACKUP_SUFFIX}. ` +
        `Codex runs a new hook only after you review it once (/hooks in Codex).`,
      'Codex will send those events - including the tool name and input of each approval request - ' +
        'to a Pixel Agents server on this machine. Everything stays local - the server listens only on ' +
        '127.0.0.1 - unless you explicitly start it with --host to expose it on your network.',
      'You can remove them at any time from Settings → Codex Hooks.',
    ].join('\n\n'),
  };
}

// ── Launch ──

function buildLaunchCommand(
  sessionId: string,
  cwd: string,
  opts?: { bypassPermissions?: boolean; resume?: boolean; prompt?: string },
): { command: string; args: string[]; env?: Record<string, string> } {
  const args = opts?.resume ? ['resume', sessionId] : [];
  if (opts?.bypassPermissions) args.push('--dangerously-bypass-approvals-and-sandbox');
  if (opts?.prompt) args.push(opts.prompt);
  return { command: 'codex', args, env: { PWD: cwd } };
}

export const codexProvider: HookProvider = {
  kind: 'hook',
  id: 'codex',
  displayName: 'Codex',
  protocolVersion: 1,

  normalizeHookEvent,
  installHooks: async () => installCodexHooks(),
  uninstallHooks: async () => uninstallCodexHooks(),
  areHooksInstalled: async () => areCodexHooksInstalled(),
  consentDisclosure,

  formatToolStatus,
  permissionExemptTools: new Set(),
  subagentToolNames: new Set(),
  readingTools: new Set(['view_image', 'web_search', 'read_file', 'list_dir', 'grep_files']),

  parseTranscriptLine,
  recentSessions,
  buildLaunchCommand,
};
