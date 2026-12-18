/** Fork: how the office names an agent's model (its last reply's, e.g. claude-opus-5-5). */

export type ModelAlias = (typeof KINDS)[number];

/** Claude's kinds, the menu's order (Fable, Opus, Sonnet, Haiku). */
const KINDS = ['fable', 'opus', 'sonnet', 'haiku'] as const;

/** "Opus 5.5" for claude-opus-5-5 (Codex's names as they are). */
export function modelLabel(id: string): string {
  const m = /^claude-([a-z]+)-(\d+)-(\d+)/.exec(id);
  return m ? `${m[1][0].toUpperCase()}${m[1].slice(1)} ${m[2]}.${m[3]}` : id;
}

/** 'opus' for claude-opus-5-5; 'other' for Codex's or an unknown kind (the badge's colour). */
export function modelKind(id: string): string {
  const kind = /^claude-([a-z]+)-/.exec(id)?.[1] ?? '';
  return KINDS.some((k) => k === kind) ? kind : 'other';
}

/** How many agents run each model, in the menu's order; unknown ('') left out. */
export function modelCounts(models: string[]): Array<[string, number]> {
  const counts = new Map<string, number>();
  for (const m of models) if (m) counts.set(m, (counts.get(m) ?? 0) + 1);
  const rank = (m: string) => {
    const i = KINDS.findIndex((k) => k === modelKind(m));
    return i < 0 ? KINDS.length : i;
  };
  return [...counts].sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0]));
}

/** The models the menu offers: Claude Code's aliases for the latest of each. */
// ponytail: the versions are only labels (the alias always runs the latest); bump them
// when a new model ships.
export const MODELS: Array<{ alias: ModelAlias; label: string }> = [
  { alias: 'fable', label: 'Fable 5.2' },
  { alias: 'opus', label: 'Opus 5.5' },
  { alias: 'sonnet', label: 'Sonnet 5.5' },
  { alias: 'haiku', label: 'Haiku 5.5' },
];
