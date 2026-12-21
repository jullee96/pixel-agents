import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

import { describe, expect, it } from 'vitest';

import { nicknamesByRole } from '../src/agentRoles.js';
import { orgMessage } from '../src/org.js';

describe('seat names (the name last given in each role)', () => {
  it('takes the newest nickname per role and rides on the org message', () => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'pixel-seatnames-'));
    process.env.HOME = home;
    const dir = path.join(home, '.pixel-agents');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(
      path.join(dir, 'agent-roles.json'),
      JSON.stringify({ 's1#': 'A 파트장', 's2#': 'A 파트장', 's3#': 'B 파트장', 's4#': '' }),
    );
    fs.writeFileSync(
      path.join(dir, 'agent-nicknames.json'),
      JSON.stringify({ 's1#': '하나', 's2#': '둘', 's3#': '셋', 's5#': '혼자' }),
    );
    expect(nicknamesByRole()).toEqual({ 'A 파트장': '둘', 'B 파트장': '셋' });
    expect(orgMessage().seatNames).toEqual({ 'A 파트장': '둘', 'B 파트장': '셋' });
  });
});
