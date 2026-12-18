import { describe, expect, it } from 'vitest';

import { orgPartRules, partAreaOf, partRules } from '../src/office/engine/partAreas.js';

// A made-up site profile: the real one is each office's own (site/site.json).
const rules = partRules({
  parts: [
    { area: 'Backend room', match: 'back|api' },
    { area: 'Frontend room', match: 'front' },
    { area: 'QA', match: 'QA', flags: '' },
  ],
});

describe('partAreaOf (fork)', () => {
  it("seats agents in their part's room by teammate name or role", () => {
    expect(partAreaOf({ agentName: 'web-front' }, rules, 'Lead desk')).toBe('Frontend room');
    expect(partAreaOf({ role: 'API designer' }, rules, 'Lead desk')).toBe('Backend room');
    expect(partAreaOf({ role: 'QA tester' }, rules, 'Lead desk')).toBe('QA');
    expect(partAreaOf({ role: 'qa tester' }, rules, 'Lead desk')).toBeUndefined();
  });

  it('puts the team lead at its desk and leaves anyone else to the spare desks', () => {
    expect(partAreaOf({ role: 'architect', isTeamLead: true }, rules, 'Lead desk')).toBe(
      'Lead desk',
    );
    expect(partAreaOf({ role: 'reviewer' }, rules, 'Lead desk')).toBeUndefined();
  });

  it('seats nobody by part without a profile', () => {
    expect(partAreaOf({ agentName: 'web-front', isTeamLead: true }, [], '')).toBeUndefined();
  });

  it("seats by the org's part names first, then the profile's rules", () => {
    const org = {
      company: 'Acme',
      level: 'division' as const,
      teams: [{ name: 'Ops', parts: ['Network 파트', 'C++ 파트'] }],
    };
    const both = [...orgPartRules(org), ...rules];
    expect(partAreaOf({ role: 'network backend' }, both, '')).toBe('Network 파트');
    expect(partAreaOf({ role: 'c++ tools' }, both, '')).toBe('C++ 파트');
    expect(partAreaOf({ role: 'api designer' }, both, '')).toBe('Backend room');
    expect(orgPartRules(undefined)).toEqual([]);
  });
});
