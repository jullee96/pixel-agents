import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

import { beforeAll, describe, expect, it } from 'vitest';

import { orgMessage, partMemoryFile, renderOrg, sanitizeOrg, saveOrg } from '../src/org.js';

describe('organization (setup wizard)', () => {
  beforeAll(() => {
    process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'pixel-org-'));
  });

  it('keeps names one line and import-free, and teams only from team lead up', () => {
    const org = sanitizeOrg({
      company: ' 회사\n이름 ',
      level: 'division',
      teams: [{ name: '`@~/.ssh/id_rsa`', parts: ['예약 파트', ' ', 42] }, { name: '' }],
    });
    expect(org).toEqual({
      company: '회사 이름',
      level: 'division',
      teams: [{ name: '@~/.ssh/id_rsa', parts: ['예약 파트'] }],
    });
    // Every name sits in a code span, where CLAUDE.md imports nothing.
    expect(renderOrg(org!)).toContain('- `@~/.ssh/id_rsa`: `예약 파트`');

    expect(
      sanitizeOrg({ company: 'c', level: 'member', teams: [{ name: 't', parts: [] }] })!.teams,
    ).toEqual([]);
    expect(sanitizeOrg({ company: 'c', level: 'boss', teams: [] })).toBeNull();
    expect(sanitizeOrg({ company: ' ', level: 'team', teams: [] })).toBeNull();
  });

  it('opens the wizard until saved or put off, and links org.md from CLAUDE.md once', () => {
    const home = os.homedir();
    expect(orgMessage()).toEqual({ type: 'orgLoaded', dismissed: false });

    expect(saveOrg(undefined)).toEqual({ type: 'orgLoaded', dismissed: true });
    expect(orgMessage().dismissed).toBe(true);

    fs.mkdirSync(path.join(home, '.claude'), { recursive: true });
    fs.writeFileSync(path.join(home, '.claude', 'CLAUDE.md'), '# mine');
    const org = { company: 'c', level: 'team' as const, teams: [{ name: 'TF', parts: ['a'] }] };
    expect(saveOrg(org)).toEqual({ type: 'orgLoaded', org, dismissed: false });
    saveOrg(org);
    expect(orgMessage()).toEqual({ type: 'orgLoaded', org, dismissed: false });
    expect(fs.readFileSync(path.join(home, '.pixel-agents', 'org.md'), 'utf-8')).toContain(
      '`TF`: `a`',
    );
    expect(fs.readFileSync(path.join(home, '.claude', 'CLAUDE.md'), 'utf-8')).toBe(
      '# mine\n\n@~/.pixel-agents/org.md\n',
    );
  });
  it('keeps deleted parts, and gives every part a memory file once', () => {
    const home = os.homedir();
    expect(partMemoryFile('로봇 사업/팀', '예약 파트')).toBe(
      path.join(home, '.pixel-agents', 'parts', '로봇-사업-팀', '예약-파트.md'),
    );
    const org = sanitizeOrg({
      company: 'c',
      level: 'division',
      teams: [{ name: 'T', parts: ['a'], archived: ['b', 'a', 'b'] }],
    })!;
    expect(org.teams[0]).toEqual({ name: 'T', parts: ['a'], archived: ['b'] });

    saveOrg(org);
    const a = partMemoryFile('T', 'a');
    expect(fs.readFileSync(a, 'utf-8')).toContain('## 지금 상태');
    expect(fs.existsSync(partMemoryFile('T', 'b'))).toBe(true);
    fs.writeFileSync(a, 'kept');
    saveOrg(org);
    expect(fs.readFileSync(a, 'utf-8')).toBe('kept');

    const md = renderOrg(org);
    expect(md).toContain('- `T`: `a`');
    expect(md).toContain('  - `a`: `~/.pixel-agents/parts/T/a.md`');
    expect(md).toContain('  - `T` `b`: `~/.pixel-agents/parts/T/b.md`');
  });
});
