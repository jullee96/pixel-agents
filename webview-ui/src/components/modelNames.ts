import { useSyncExternalStore } from 'react';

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

const KIND_NAMES: Record<ModelAlias, string> = {
  fable: 'Fable',
  opus: 'Opus',
  sonnet: 'Sonnet',
  haiku: 'Haiku',
};

/** [major, minor] of a Claude model id (claude-opus-5-5 → [5, 5]); null for another. */
function version(id: string): [number, number] | null {
  const m = /^claude-[a-z]+-(\d+)-(\d+)/.exec(id);
  return m ? [Number(m[1]), Number(m[2])] : null;
}

function newer(a: string, b: string): boolean {
  const va = version(a);
  const vb = version(b);
  if (!va || !vb) return !!va;
  return va[0] !== vb[0] ? va[0] > vb[0] : va[1] > vb[1];
}

export type ModelChoice = { alias: ModelAlias; label: string };

/** The newest model of each kind among the agents running now (the team panel reports them). */
let running: Partial<Record<ModelAlias, string>> = {};
const listeners = new Set<() => void>();

function buildChoices(): ModelChoice[] {
  return KINDS.map((alias) => {
    const id = running[alias];
    return { alias, label: id ? modelLabel(id) : KIND_NAMES[alias] };
  });
}
let choices = buildChoices();

/** Records the models the agents run now (their last replies'); others and '' are skipped. */
export function noteRunningModels(ids: string[]): void {
  const next: Partial<Record<ModelAlias, string>> = {};
  for (const id of ids) {
    const kind = KINDS.find((k) => k === modelKind(id));
    if (!kind) continue;
    const cur = next[kind];
    if (!cur || newer(id, cur)) next[kind] = id;
  }
  if (KINDS.every((k) => next[k] === running[k])) return;
  running = next;
  choices = buildChoices();
  for (const l of listeners) l();
}

/**
 * The models a menu offers, in its order: Claude Code's aliases, each labelled with the
 * version an agent runs now ("Opus 5.5"), or just its name when none does. Choosing one
 * still sends the alias, which Claude Code runs as the latest of that kind.
 */
export const modelChoices = (): ModelChoice[] => choices;

export function useModelChoices(): ModelChoice[] {
  return useSyncExternalStore((l) => {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, modelChoices);
}
