/**
 * Which part's daily board is open (fork feature): opened from the board in its room,
 * with the part's members as the office knew them then. DOM-free.
 */

export interface BoardMember {
  agentId: number;
  /** Teammate name or session label. */
  name: string;
  role?: string;
}

export interface OpenBoard {
  label: string;
  color: string;
  members: BoardMember[];
}

let open: OpenBoard | null = null;
const listeners = new Set<() => void>();

export const dailyBoard = {
  open(board: OpenBoard): void {
    open = board;
    for (const l of listeners) l();
  },
  close(): void {
    open = null;
    for (const l of listeners) l();
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  snapshot(): OpenBoard | null {
    return open;
  },
};

/** Tokens a member spent today, as the board counts them: what it read fresh and wrote. */
export function spentTokens(t: { input: number; output: number; cacheWrite: number }): number {
  return t.input + t.cacheWrite + t.output;
}

/** Each member's share of the part's work (0-1), by tokens spent, else by tool calls. */
export function workShares(
  members: Array<{ agentId: number; tokens: number; tools: number }>,
): Map<number, number> {
  const byTokens = members.reduce((n, m) => n + m.tokens, 0);
  const byTools = members.reduce((n, m) => n + m.tools, 0);
  const total = byTokens || byTools;
  return new Map(
    members.map((m) => [m.agentId, total ? (byTokens ? m.tokens : m.tools) / total : 0]),
  );
}

/** "12.3k", "1.2M": a token count at a glance. */
export function shortCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}
