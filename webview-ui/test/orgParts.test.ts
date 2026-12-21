import { describe, expect, it } from 'vitest';

import type { Org } from '../../core/src/messages.js';
import { archivedParts, archivePart, isOrgPart, wizardTeams } from '../src/org/orgStore.js';

const org: Org = {
  company: 'c',
  level: 'division',
  teams: [
    { name: 'A', parts: ['a1', 'a2'] },
    { name: 'B', parts: ['b1'], archived: ['b0'] },
  ],
};

describe('deleting and restoring parts (fork)', () => {
  it('moves a deleted part to its team archive, once', () => {
    const next = archivePart(archivePart(org, 'a2'), 'a2');
    expect(next.teams[0]).toEqual({ name: 'A', parts: ['a1'], archived: ['a2'] });
    expect(next.teams[1]).toBe(org.teams[1]);
    expect([...archivedParts(next)]).toEqual(['a2', 'b0']);
    expect(isOrgPart(next, 'a2')).toBe(false);
    expect(isOrgPart(next, 'a1')).toBe(true);
  });

  it('archives a part the wizard drops, and restores one typed back', () => {
    const typed: Record<string, string[]> = { A: ['a1'], B: ['b1', 'b0'] };
    expect(wizardTeams(org, ['A', 'B', 'C'], (t) => typed[t] ?? [])).toEqual([
      { name: 'A', parts: ['a1'], archived: ['a2'] },
      { name: 'B', parts: ['b1', 'b0'] },
      { name: 'C', parts: [] },
    ]);
  });
});
