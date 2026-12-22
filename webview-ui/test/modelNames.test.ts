import { describe, expect, it } from 'vitest';

import {
  isCurrentModel,
  modelChoices,
  modelCounts,
  modelKind,
  modelLabel,
  noteCatalog,
  noteRunningModels,
  olderModels,
} from '../src/components/modelNames.js';

describe('model names (team panel)', () => {
  it('labels and colours Claude models, keeps others as they are', () => {
    expect(modelLabel('claude-opus-5-5')).toBe('Opus 5.5');
    expect(modelLabel('gpt-5-codex')).toBe('gpt-5-codex');
    expect(modelKind('claude-haiku-4-5-20251001')).toBe('haiku');
    expect(modelKind('gpt-5-codex')).toBe('other');
  });

  it("counts each model in the menu's order, unknown left out", () => {
    expect(
      modelCounts(['claude-sonnet-5-5', 'claude-opus-5-5', '', 'gpt-5-codex', 'claude-opus-5-5']),
    ).toEqual([
      ['claude-opus-5-5', 2],
      ['claude-sonnet-5-5', 1],
      ['gpt-5-codex', 1],
    ]);
  });

  it('labels each menu choice with the newest version running now, else just its name', () => {
    noteRunningModels([
      'claude-opus-4-6',
      'claude-opus-5-5',
      'claude-sonnet-5-5',
      'gpt-5-codex',
      '',
    ]);
    expect(modelChoices()).toEqual([
      { alias: 'fable', label: 'Fable' },
      { alias: 'opus', label: 'Opus 5.5' },
      { alias: 'sonnet', label: 'Sonnet 5.5' },
      { alias: 'haiku', label: 'Haiku' },
    ]);
    noteRunningModels(['claude-opus-5-10', 'claude-opus-5-9']); // minor versions compare as numbers
    expect(modelChoices()[1]).toEqual({ alias: 'opus', label: 'Opus 5.10' });
  });

  // After the alias test above: once Claude Code's catalog arrives, it is the list.
  it("offers Claude Code's catalog once it arrives, a new model as soon as it is listed", () => {
    noteCatalog([
      { id: 'claude-opus-5-6', name: 'Opus 5.6', main: true },
      { id: 'claude-sonnet-5-5', name: 'Sonnet 5.5', main: true },
      { id: 'claude-opus-5-5', name: 'Opus 5.5', main: false },
    ]);
    expect(modelChoices()).toEqual([
      { alias: 'claude-opus-5-6', label: 'Opus 5.6' },
      { alias: 'claude-sonnet-5-5', label: 'Sonnet 5.5' },
    ]);
    expect(olderModels()).toEqual([{ alias: 'claude-opus-5-5', label: 'Opus 5.5' }]);
    noteCatalog([]); // an empty answer keeps what we had
    expect(modelChoices()).toHaveLength(2);
    expect(isCurrentModel('claude-opus-5-6', 'claude-opus-5-6')).toBe(true);
    expect(isCurrentModel('claude-opus-5-6', 'claude-opus-5-5')).toBe(false);
    expect(isCurrentModel('opus', 'claude-opus-5-5')).toBe(true);
  });
});
