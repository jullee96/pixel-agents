import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

import { describe, expect, it } from 'vitest';

import { claudeModels, codexModels, isClaudeModel, lastModel } from '../src/agentModel.js';

const write = (lines: unknown[]) => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'pixel-model-')), 's.jsonl');
  fs.writeFileSync(file, lines.map((l) => JSON.stringify(l)).join('\n') + '\n');
  return file;
};

describe('agent model (menu)', () => {
  it("takes Claude's last real reply, not a tool's model input or a synthetic one", () => {
    const file = write([
      { type: 'assistant', message: { model: 'claude-opus-5-5' } },
      { type: 'assistant', message: { model: 'claude-haiku-5-5' } },
      { type: 'user', message: { content: [{ type: 'tool_use', input: { model: 'sonnet' } }] } },
      { type: 'assistant', message: { model: '<synthetic>' } },
    ]);
    expect(lastModel(file)).toBe('claude-haiku-5-5');
  });

  it("takes Codex's turn context, and '' when there is none or no file", () => {
    expect(lastModel(write([{ type: 'turn_context', payload: { model: 'gpt-5-codex' } }]))).toBe(
      'gpt-5-codex',
    );
    expect(lastModel(write([{ type: 'user' }]))).toBe('');
    expect(lastModel('/nope/none.jsonl')).toBe('');
  });
});

it('offers only listed Codex models and handles missing caches', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'pixel-catalog-'));
  expect(codexModels(home)).toEqual([]);
  fs.writeFileSync(
    path.join(home, 'models_cache.json'),
    JSON.stringify({
      models: [
        { slug: 'example-1.2', visibility: 'list' },
        { slug: 'hidden', visibility: 'hide' },
        { slug: '--flag', visibility: 'list' },
      ],
    }),
  );
  expect(codexModels(home)).toEqual(['example-1.2']);
});

it("offers Claude Code's catalog for the account, newest file first, ids it can type safely", () => {
  const config = fs.mkdtempSync(path.join(os.tmpdir(), 'pixel-claude-'));
  expect(claudeModels(config)).toEqual([]);
  const dir = path.join(config, 'cache', 'model-catalog');
  fs.mkdirSync(dir, { recursive: true });
  const catalog = (models: unknown[]) => JSON.stringify({ catalog: { config: { models } } });
  fs.writeFileSync(
    path.join(dir, 'org-old-cc.json'),
    catalog([{ id: 'claude-opus-5-5', name: 'Opus 5.5', section: 'main' }]),
  );
  fs.utimesSync(path.join(dir, 'org-old-cc.json'), 1, 1);
  fs.writeFileSync(
    path.join(dir, 'tok-x-cc.json'),
    catalog([{ id: 'claude-tok-1', section: 'main' }]),
  );
  fs.writeFileSync(path.join(dir, 'org-cc.badges.json'), '{}');
  fs.writeFileSync(
    path.join(dir, 'org-new-cc.json'),
    catalog([
      { id: 'claude-opus-5-6', name: 'Opus 5.6', section: 'main' },
      { id: 'claude-opus-4-8', name: 'Opus 4.8', section: 'overflow' },
      { id: 'claude-x; rm -rf ~', name: 'bad', section: 'main' },
      { id: 'claude-sonnet-5-5', section: 'main' },
    ]),
  );
  expect(claudeModels(config)).toEqual([
    { id: 'claude-opus-5-6', name: 'Opus 5.6', main: true },
    { id: 'claude-opus-4-8', name: 'Opus 4.8', main: false },
    { id: 'claude-sonnet-5-5', name: 'claude-sonnet-5-5', main: true },
  ]);
  expect(isClaudeModel('opus')).toBe(true);
  expect(isClaudeModel('claude-opus-5-6')).toBe(true);
  expect(isClaudeModel('claude-opus-5-6\n/exit')).toBe(false);
  expect(isClaudeModel('gpt-5-codex')).toBe(false);
});
