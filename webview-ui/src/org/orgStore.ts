/**
 * The organization from the setup wizard (fork feature; server/src/org.ts), fed by
 * useExtensionMessages like usage/usageStore.ts: undefined until the server says.
 */

import type { Org } from '../../../core/src/messages.js';

export interface OrgState {
  org?: Org;
  /** "Later" was pressed: the wizard no longer opens by itself. */
  dismissed: boolean;
}

let state: OrgState | undefined;
const listeners = new Set<() => void>();

export function handleOrgMessage(msg: { type?: unknown; [key: string]: unknown }): boolean {
  if (msg.type !== 'orgLoaded') return false;
  state = { org: msg.org as Org | undefined, dismissed: msg.dismissed === true };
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
