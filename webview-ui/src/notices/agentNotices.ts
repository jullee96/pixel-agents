/**
 * What agents are waiting on the user for (fork feature): a permission to grant, an
 * answer to give, or a finished turn to check. One notice per agent, newest first,
 * gone once the agent is busy again or the user opens it. DOM-free.
 */

import type { OfficeState } from '../office/engine/officeState.js';
import type { ToolActivity } from '../office/types.js';

export type NoticeKind = 'permission' | 'input' | 'done';

export interface AgentNotice {
  agentId: number;
  kind: NoticeKind;
  /** When it came (epoch ms). */
  at: number;
}

let notices: readonly AgentNotice[] = [];
const listeners = new Set<() => void>();

function set(next: readonly AgentNotice[]): void {
  notices = next;
  for (const l of listeners) l();
}

export const agentNotices = {
  /** The agent now waits on the user for `kind` (replaces its older notice). */
  note(agentId: number, kind: NoticeKind, now = Date.now()): void {
    set([{ agentId, kind, at: now }, ...notices.filter((n) => n.agentId !== agentId)]);
  },
  /** The agent no longer waits (busy again, opened, closed). */
  clear(agentId: number): void {
    if (notices.some((n) => n.agentId === agentId))
      set(notices.filter((n) => n.agentId !== agentId));
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  snapshot(): readonly AgentNotice[] {
    return notices;
  },
};

/** Who an agent is, for people: its nickname, its role, its teammate name, else its folder. */
export function agentLabel(officeState: OfficeState, agentId: number): string {
  const c = officeState.characters.get(agentId);
  return c?.nickname || c?.role || c?.agentName || c?.directoryName || `Agent ${agentId}`;
}

/** What the agent waits on, when its tools say: the call held for permission. */
export function pendingTool(tools: ToolActivity[] | undefined): string | undefined {
  return tools?.filter((t) => !t.done && t.permissionWait).at(-1)?.status;
}
