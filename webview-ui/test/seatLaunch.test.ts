import { describe, expect, it } from 'vitest';

import type { SeatOwner } from '../src/office/seatLaunch.js';
import { seatAgent, teammateRequest } from '../src/office/seatLaunch.js';

// Made-up owners: the real ones are each office's own (site/site.json).
const lead: SeatOwner = {
  kind: 'session',
  name: 'lead',
  title: 'Team lead',
  sessionId: '00000000-0000-4000-8000-000000000000',
  directoryPath: '/tmp/app',
};
const me: SeatOwner = { ...lead, name: 'me', title: 'Me' };
const backend: SeatOwner = { kind: 'teammate', name: 'backend', title: 'Backend lead' };
const qa: SeatOwner = { kind: 'teammate', name: 'qa', title: 'QA lead' };

describe('seatAgent', () => {
  const chars = [
    { id: 1, nickname: 'me' },
    { id: 2, nickname: 'lead', agentName: undefined },
    { id: 3, agentName: 'backend-fix' },
    { id: 4, agentName: 'qa', isSubagent: true },
  ];

  it('finds a session owner by nickname and a teammate by name or suffixed name', () => {
    expect(seatAgent(lead, chars)).toBe(2);
    expect(seatAgent(me, chars)).toBe(1);
    expect(seatAgent(backend, chars)).toBe(3);
  });

  it('treats an away owner (or a sub-agent namesake) as away', () => {
    expect(seatAgent(qa, chars)).toBeUndefined();
    expect(seatAgent({ ...lead, name: 'someone else' }, chars)).toBeUndefined();
  });

  it('finds a renamed session owner, or its Codex counterpart, by session id', () => {
    const sessions = new Map([
      [5, [lead.sessionId]],
      [6, ['codex-1', lead.sessionId]],
    ]);
    const renamed = [{ id: 5, nickname: '두부' }];
    expect(seatAgent(lead, renamed, sessions)).toBe(5);
    expect(seatAgent(lead, [{ id: 6, nickname: '두부' }], sessions)).toBe(6);
    expect(seatAgent(lead, renamed)).toBeUndefined();
  });

  it("fills the profile's request template", () => {
    expect(
      teammateRequest('Backend room', backend, 'Opus', '{room}: start {title} on {model}'),
    ).toBe('Backend room: start Backend lead on Opus');
  });
});
