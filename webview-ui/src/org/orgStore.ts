/**
 * The organization from the setup wizard (fork feature; server/src/org.ts), fed by
 * useExtensionMessages like usage/usageStore.ts: undefined until the server says.
 */

import type { Org, OrgTeam } from '../../../core/src/messages.js';

export interface OrgState {
  org?: Org;
  /** "Later" was pressed: the wizard no longer opens by itself. */
  dismissed: boolean;
  /** The name last given to an agent in each role, by role (a seat shows it while away). */
  seatNames?: Record<string, string>;
}

let state: OrgState | undefined;
const listeners = new Set<() => void>();

export function handleOrgMessage(msg: { type?: unknown; [key: string]: unknown }): boolean {
  if (msg.type !== 'orgLoaded') return false;
  state = {
    org: msg.org as Org | undefined,
    dismissed: msg.dismissed === true,
    seatNames: (msg.seatNames as Record<string, string> | undefined) ?? {},
  };
  for (const l of listeners) l();
  return true;
}

export const orgState = (): OrgState | undefined => state;

export function subscribeOrg(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The team and part names, for the launch drawer's role suggestions. */
export function orgRoleNames(org: Org | undefined): string[] {
  return org ? [...new Set(org.teams.flatMap((t) => [t.name, ...t.parts]))] : [];
}

/** Fork: the org with `part` deleted: moved to its team's archived list (its memory file
 *  and conversations stay; the wizard can bring it back). */
export function archivePart(org: Org, part: string): Org {
  return {
    ...org,
    teams: org.teams.map((t) =>
      t.parts.includes(part)
        ? {
            ...t,
            parts: t.parts.filter((p) => p !== part),
            archived: [...new Set([...(t.archived ?? []), part])],
          }
        : t,
    ),
  };
}

/** The teams the wizard saves: parts as typed. A part it no longer lists joins its team's
 *  archived list (memory kept), and one typed back leaves it. */
export function wizardTeams(
  org: Org | undefined,
  names: string[],
  partsOf: (team: string) => string[],
): OrgTeam[] {
  return names.map((name) => {
    const old = org?.teams.find((t) => t.name === name);
    const parts = partsOf(name);
    const archived = [...new Set([...(old?.archived ?? []), ...(old?.parts ?? [])])].filter(
      (p) => !parts.includes(p),
    );
    return archived.length > 0 ? { name, parts, archived } : { name, parts };
  });
}

/** Every deleted part (their room tags and boards are hidden). */
export function archivedParts(org: Org | undefined): Set<string> {
  return new Set(org?.teams.flatMap((t) => t.archived ?? []) ?? []);
}

/** Whether `name` is a live part of the org (a room tag that can be deleted). */
export function isOrgPart(org: Org | undefined, name: string): boolean {
  return !!org?.teams.some((t) => t.parts.includes(name));
}
