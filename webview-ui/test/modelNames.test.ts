import { describe, expect, it } from 'vitest';

import { modelCounts, modelKind, modelLabel } from '../src/components/modelNames.js';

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
});
