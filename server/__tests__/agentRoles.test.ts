import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

import { beforeAll, describe, expect, it } from 'vitest';

import { nicknameOf, roleKey, roleOf, saveNickname, saveRole } from '../src/agentRoles.js';

describe('agent roles', () => {
  beforeAll(() => {
    process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'pixel-roles-'));
  });

  it('keeps a Teammate apart from the Lead whose session it shares, and tidies what it stores', () => {
    const lead = { sessionId: 's1', agentName: undefined };
    const mate = { sessionId: 's1', agentName: 'researcher' };
    expect(roleKey(lead)).not.toBe(roleKey(mate));

    expect(saveRole(mate, '  조사   담당 ')).toBe('조사 담당');
    expect(roleOf(mate)).toBe('조사 담당');
    expect(roleOf(lead)).toBe('');

    saveRole(mate, '');
    expect(roleOf(mate)).toBe('');
  });

  it("names an agent by its nickname, else its session's /rename, which a Teammate does not take", () => {
    const provider = { sessionName: () => '하나' };
    const lead = { sessionId: 's2', agentName: undefined, jsonlFile: '/t.jsonl' };
    const mate = { sessionId: 's2', agentName: 'researcher', jsonlFile: '/t.jsonl' };
    expect(nicknameOf(lead, provider)).toBe('하나');
    expect(nicknameOf(mate, provider)).toBe('');

    saveNickname(lead, '  팀장  ');
    expect(nicknameOf(lead, provider)).toBe('팀장');
    expect(roleOf(lead)).toBe('');

    saveNickname(lead, '');
    expect(nicknameOf(lead, provider)).toBe('하나');
    expect(nicknameOf(lead, null)).toBe('');
  });
});
