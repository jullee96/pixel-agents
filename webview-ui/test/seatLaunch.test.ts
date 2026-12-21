import { describe, expect, it } from 'vitest';

import type { SeatOwner } from '../src/office/seatLaunch.js';
import {
  seatAgent,
  seatLabel,
  seatName,
  seatOwners,
  seatRoomFor,
  teammateRequest,
} from '../src/office/seatLaunch.js';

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
    const renamed = [{ id: 5, nickname: '하나' }];
    expect(seatAgent(lead, renamed, sessions)).toBe(5);
    expect(seatAgent(lead, [{ id: 6, nickname: '하나' }], sessions)).toBe(6);
    expect(seatAgent(lead, renamed)).toBeUndefined();
  });

  it("fills the profile's request template", () => {
    expect(
      teammateRequest('Backend room', backend, 'Opus', '{room}: start {title} on {model}'),
    ).toBe('Backend room: start Backend lead on Opus');
  });
});

it('shows seat titles for paired sessions and teammates while keeping explicit roles', () => {
  const owners = {
    a: { ...lead, title: 'Alex · Service lead' },
    b: { ...backend, title: 'Alex · Backend lead' },
    c: { ...qa, title: 'Sam · QA lead' },
  };
  const sessions = new Map([[1, ['other', lead.sessionId]]]);
  expect(seatLabel({ id: 1, nickname: 'Pat' }, sessions, owners)).toBe('Pat · Service lead');
  expect(seatLabel({ id: 2, agentName: 'backend-fix' }, sessions, owners)).toBe(
    'Alex · Backend lead',
  );
  expect(seatLabel({ id: 3, agentName: 'qa' }, sessions, owners)).toBe('Sam · QA lead');
  expect(seatLabel({ id: 1, nickname: 'Pat', role: 'Director' }, sessions, owners)).toBe(
    'Pat · Director',
  );
  expect(seatLabel({ id: 4, nickname: 'Alex' }, sessions, owners)).toBe('Alex');
});

it('matches independent seats by title even after a rename, ignoring old teammates', () => {
  const owner: SeatOwner = {
    kind: 'independent',
    name: 'backend',
    title: 'Alex · Backend lead',
    directoryPath: '/tmp/app',
  };
  expect(
    seatAgent(owner, [
      { id: 1, agentName: 'backend' },
      { id: 2, nickname: 'Alex', role: 'QA lead' },
      { id: 3, nickname: 'Pat', role: 'Backend lead' },
    ]),
  ).toBe(3);
});

it('adds wizard part seats with their team directory and keeps configured sessions', () => {
  const owners = seatOwners(
    {
      company: 'Test',
      level: 'division',
      teams: [{ name: 'TF팀', parts: ['기존 파트', '네트워크 파트'] }],
    },
    { 'TF팀 팀장석': lead, '기존 파트': me },
  );
  expect(owners['기존 파트']).toBe(me);
  expect(owners['네트워크 파트']).toEqual({
    kind: 'independent',
    name: '',
    title: '네트워크 파트장',
    directoryPath: lead.directoryPath,
  });
  expect(seatRoomFor({ id: 2, nickname: 'me', role: '네트워크 파트장' }, new Map(), owners)).toBe(
    '네트워크 파트',
  );
  expect(
    seatRoomFor({ id: 3, nickname: 'renamed' }, new Map([[3, [lead.sessionId]]]), owners),
  ).toBe('TF팀 팀장석');
});

describe('seatName', () => {
  const owner: SeatOwner = { kind: 'teammate', name: 'a-part', title: '하나 · A 파트장' };
  it('shows the name last given in the role over the character in the title', () => {
    expect(seatName(owner, { 'A 파트장': '둘' })).toBe('둘');
    expect(seatName(owner, {})).toBe('하나');
    expect(seatName({ ...owner, title: 'A 파트장' }, {})).toBe('');
  });
});
