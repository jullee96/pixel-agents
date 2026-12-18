import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

import { beforeAll, describe, expect, it } from 'vitest';

import {
  accountKey,
  accountMove,
  agentBusy,
  handoffMarkdown,
  pairOf,
  savePair,
  sessionsOf,
} from '../src/agentSwitch.js';
import type { AgentState } from '../src/types.js';

describe('agent CLI switch', () => {
  beforeAll(() => {
    process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'pixel-switch-'));
  });

  it('hands off the conversation without its thinking, tools on one line', () => {
    const md = handoffMarkdown(
      [
        { role: 'user', text: '로그인 버그 고쳐 줘' },
        { role: 'thinking', text: 'secret reasoning' },
        { role: 'tool', text: 'Running:\n  npm test' },
        { role: 'assistant', text: '고쳤어요.' },
      ],
      'Claude Code',
      '/w/app',
      '/t/s1.jsonl',
    );
    expect(md).toContain('# 인수인계: Claude Code 세션');
    expect(md).toContain('/t/s1.jsonl');
    expect(md).toContain('### 사용자\n\n로그인 버그 고쳐 줘');
    expect(md).toContain('- Running: npm test');
    expect(md).toContain('### 에이전트\n\n고쳤어요.');
    expect(md).not.toContain('secret reasoning');
  });

  it('pairs the sessions both ways, so either side finds the other', () => {
    expect(pairOf('c1')).toEqual({});
    const pair = {
      claude: { sessionId: 'c1', transcript: '/t/c1.jsonl' },
      codex: { sessionId: 'x1', transcript: '/t/x1.jsonl' },
    };
    savePair(pair);
    expect(pairOf('c1')).toEqual(pair);
    expect(pairOf('x1').claude.sessionId).toBe('c1');
  });

  it('finds the way home from a session its CLI has not named yet', () => {
    const pair = { claude: { sessionId: 'c2', transcript: '/t/c2.jsonl' } };
    savePair(pair, 'placeholder-1');
    expect(pairOf('placeholder-1').claude.sessionId).toBe('c2');
    // The office hears both, so the seat pinned to c2 finds the agent under its new id.
    expect(sessionsOf({ sessionId: 'placeholder-1' })).toEqual(['placeholder-1', 'c2']);
    expect(sessionsOf({ sessionId: 'lonely' })).toEqual(['lonely']);
  });
});

describe('agentBusy (account chip moves agents at rest only)', () => {
  const at = (over: Partial<AgentState> = {}) =>
    ({ activeToolIds: new Set<string>(), permissionSent: false, ...over }) as AgentState;

  it('waits out a turn, a tool, a permission prompt, or a Teammate still working', () => {
    const lead = at();
    expect(agentBusy([], 1, lead)).toBe(false);
    expect(agentBusy([], 1, at({ turnActive: true }))).toBe(true);
    expect(agentBusy([], 1, at({ activeToolIds: new Set(['t']) }))).toBe(true);
    expect(agentBusy([], 1, at({ permissionSent: true }))).toBe(true);
    expect(agentBusy([[2, at({ leadAgentId: 1, turnActive: true })]], 1, lead)).toBe(true);
    expect(agentBusy([[2, at({ leadAgentId: 9, turnActive: true })]], 1, lead)).toBe(false);
  });
});

describe('accountMove (a Claude agent moved to another account)', () => {
  it('resumes a session that began on the target account, or whose owner is unknown', () => {
    expect(accountMove({}, 'own', 'own')).toEqual({ handoff: false });
    expect(accountMove({}, undefined, 'own')).toEqual({ handoff: false });
  });

  it('hands one that began on another login to a new session there', () => {
    expect(accountMove({}, 'default', 'own')).toEqual({ handoff: true, back: undefined });
  });

  it('goes back to the session it left on the target account, while its transcript is there', () => {
    const transcript = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'pixel-move-')), 'b.jsonl');
    const left = { sessionId: 'b', transcript };
    expect(accountMove({ [accountKey('own')]: left }, 'default', 'own')).toEqual({
      handoff: true,
      back: undefined,
    });
    fs.writeFileSync(transcript, '');
    expect(accountMove({ [accountKey('own')]: left }, 'default', 'own')).toEqual({
      handoff: true,
      back: left,
    });
  });
});
