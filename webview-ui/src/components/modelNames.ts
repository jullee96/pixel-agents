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

/** What a menu sends (an alias, or a model id from Claude Code's catalog) and shows. */
export type ModelChoice = { alias: string; label: string };

/** A model Claude Code's /model picker offers (the server reads its catalog). */
export type CatalogModel = { id: string; name: string; main: boolean };

/** The newest model of each kind among the agents running now (the team panel reports them). */
let running: Partial<Record<ModelAlias, string>> = {};
/** Claude Code's own list for the account, newest models included as soon as it has them. */
let catalog: CatalogModel[] = [];
const listeners = new Set<() => void>();

type Snapshot = { choices: ModelChoice[]; older: ModelChoice[] };

function build(): Snapshot {
  if (catalog.some((m) => m.main)) {
    const pick = (main: boolean) =>
      catalog.filter((m) => m.main === main).map((m) => ({ alias: m.id, label: m.name }));
    return { choices: pick(true), older: pick(false) };
  }
  // No catalog yet: the aliases, each with the version an agent runs now (or just its name).
  const choices = KINDS.map((alias) => {
    const id = running[alias];
    return { alias: alias as string, label: id ? modelLabel(id) : KIND_NAMES[alias] };
  });
  return { choices, older: [] };
}
let snapshot = build();

function changed(): void {
  snapshot = build();
  for (const l of listeners) l();
}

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
  changed();
}

/** Records Claude Code's model catalog as an agentModel message carried it. */
export function noteCatalog(models: CatalogModel[] | undefined): void {
  if (!models?.length || JSON.stringify(models) === JSON.stringify(catalog)) return;
  catalog = models;
  changed();
}

/**
 * The models a menu offers, in its order: Claude Code's main list (so Opus 5.6 is there the
 * day Claude Code has it), or, before the catalog arrives, the aliases labelled with the
 * versions agents run now. `older` is Claude Code's "more models".
 */
export const modelChoices = (): ModelChoice[] => snapshot.choices;
export const olderModels = (): ModelChoice[] => snapshot.older;

/** Whether a choice is the model an agent runs: its exact id, or an alias of its kind. */
export function isCurrentModel(choice: string, model: string | undefined): boolean {
  if (!model) return false;
  return choice.startsWith('claude-') ? choice === model : modelKind(model) === choice;
}

function useSnapshot(): Snapshot {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    () => snapshot,
  );
}

export const useModelChoices = (): ModelChoice[] => useSnapshot().choices;
export const useOlderModels = (): ModelChoice[] => useSnapshot().older;
