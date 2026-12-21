/**
 * Who sits at each tagged room (fork feature), and how the office brings them in when
 * they are away: a session resumes its last conversation; a teammate is asked of the team
 * lead, who starts teammates. The rooms and people come from the site profile (site.ts);
 * without one no tag is a button. DOM-free.
 */
import { orgState } from '../org/orgStore.js';
import type { SeatOwner } from '../site.js';
import { SITE } from '../site.js';

export type { SeatOwner };

// ponytail: sessions are pinned by id in the profile; a lead that starts a new
// conversation needs its id updated there (or the server could look it up by nickname).
export const SEAT_OWNERS: Readonly<Record<string, SeatOwner>> = SITE.seats ?? {};

/** Add independent seats for wizard parts, keeping explicitly configured seats. */
export function seatOwners(
  org = orgState()?.org,
  configured = SEAT_OWNERS,
): Readonly<Record<string, SeatOwner>> {
  if (!org) return configured;
  const owners: Record<string, SeatOwner> = Object.assign(Object.create(null), configured);
  for (const team of org.teams) {
    const lead = configured[`${team.name} 팀장석`];
    const directoryPath = lead && 'directoryPath' in lead ? lead.directoryPath : '';
    for (const part of team.parts) {
      owners[part] ??= {
        kind: 'independent',
        name: '',
        title: part.endsWith('파트') ? `${part}장` : `${part} 파트장`,
        directoryPath,
      };
    }
  }
  return owners;
}

/** The team lead who starts teammates, if the profile names one. */
export const TEAM_LEAD = SITE.teamLead;

/** The models a seat can be started on, the agent menu's order. */
export const SEAT_MODELS: ReadonlyArray<readonly [string, string]> = [
  ['opus', 'Opus'],
  ['sonnet', 'Sonnet'],
  ['haiku', 'Haiku'],
  ['fable', 'Fable'],
];

interface SeatCandidate {
  id: number;
  isSubagent?: boolean;
  nickname?: string;
  agentName?: string;
  role?: string;
}

/** The office's agent that is this seat's owner, if it is in: a session by its id (or one
 *  paired with it on another CLI, `sessions`: the server's sessionIds per agent), else its
 *  nickname; a teammate by its name (a lead may give a run a suffix: backend-fix). */
export function seatAgent(
  owner: SeatOwner,
  characters: Iterable<SeatCandidate>,
  sessions?: ReadonlyMap<number, readonly string[]>,
): number | undefined {
  for (const c of characters) {
    if (c.isSubagent) continue;
    if (owner.kind === 'independent' && c.role === seatTitle(owner)) return c.id;
    if (
      owner.kind === 'session' &&
      (sessions?.get(c.id)?.includes(owner.sessionId) ||
        (c.nickname === owner.name && (!c.role || c.role === seatTitle(owner))))
    ) {
      return c.id;
    }
    if (
      owner.kind === 'teammate' &&
      (c.agentName === owner.name || c.agentName?.startsWith(`${owner.name}-`))
    ) {
      return c.id;
    }
  }
  return undefined;
}

export function seatTitle(owner: SeatOwner): string {
  return owner.title.split(' · ').slice(1).join(' · ') || owner.title;
}

/** The name a seat shows while its agent is away: the nickname last given to an agent in
 *  its role (orgStore's seatNames), else the name in its title (often the character's). */
export function seatName(
  owner: SeatOwner,
  names: Readonly<Record<string, string>> = orgState()?.seatNames ?? {},
): string {
  const titled = owner.title.includes(' · ') ? owner.title.split(' · ')[0] : '';
  return names[seatTitle(owner)] || titled;
}

const DEFAULT_REQUEST =
  '사무실 {room} 태그에서 요청: {title}을(를) {model}로 띄워 줘. 이미 떠 있으면 그대로 둬.';

/** What the team lead is asked when a teammate seat's owner is away. */
export function teammateRequest(
  room: string,
  owner: SeatOwner,
  modelLabel: string,
  template: string = SITE.teammateRequest ?? DEFAULT_REQUEST,
): string {
  return template
    .replace('{room}', room)
    .replace('{title}', owner.title)
    .replace('{model}', modelLabel);
}

/** Use the room's display title without changing the agent's instructions. */
export function seatLabel(
  ch: SeatCandidate,
  sessions: ReadonlyMap<number, readonly string[]>,
  owners = seatOwners(),
): string {
  const room = seatRoomFor(ch, sessions, owners);
  const owner = room ? owners[room] : undefined;
  const title = owner ? owner.title.split(' · ').slice(1).join(' · ') : '';
  const name = owner && title ? seatName(owner) : '';
  return [ch.nickname || name, ch.role || title].filter(Boolean).join(' · ');
}

/** A role or pinned session distinguishes agents sharing a nickname. */
export function seatRoomFor(
  ch: SeatCandidate,
  sessions: ReadonlyMap<number, readonly string[]>,
  owners = seatOwners(),
): string | undefined {
  if (ch.isSubagent) return undefined;
  const entries = Object.entries(owners);
  return (entries.find(([, o]) => ch.role === seatTitle(o)) ??
    entries.find(([, o]) => o.kind === 'session' && sessions.get(ch.id)?.includes(o.sessionId)) ??
    entries.find(([, o]) => seatAgent(o, [ch], sessions) === ch.id))?.[0];
}
