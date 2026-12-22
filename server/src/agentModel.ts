/**
 * The model an agent runs on (fork feature: its menu), as its transcript last recorded
 * it: Claude Code's assistant replies, Codex's turn contexts. Read from the end of the
 * transcript when the menu asks; nothing is kept.
 */

import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

export function codexModels(
  home = process.env.CODEX_HOME || path.join(os.homedir(), '.codex'),
): string[] {
  try {
    const cache = JSON.parse(fs.readFileSync(path.join(home, 'models_cache.json'), 'utf8'));
    return cache.models
      .filter(
        (m: { visibility?: string; slug?: string }) =>
          m?.visibility === 'list' &&
          typeof m.slug === 'string' &&
          /^[a-z0-9][a-z0-9._-]*$/i.test(m.slug),
      )
      .map((m: { slug: string }) => m.slug);
  } catch {
    return [];
  }
}

export interface ClaudeModel {
  id: string;
  name: string;
  /** In Claude Code's main list; the rest are its "more models" (older ones). */
  main: boolean;
}

/**
 * The models Claude Code's own /model picker offers an account, from the catalog it keeps
 * refreshing from Anthropic (<config dir>/cache/model-catalog/<org>-…-cc.json): a new model
 * shows up here once Claude Code has fetched it. [] when there is none yet.
 */
export function claudeModels(
  configDir = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'),
): ClaudeModel[] {
  const dir = path.join(configDir, 'cache', 'model-catalog');
  try {
    const files = fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('-cc.json') && !f.startsWith('tok-'))
      .map((f) => ({ f, t: fs.statSync(path.join(dir, f)).mtimeMs }))
      .sort((a, b) => b.t - a.t);
    for (const { f } of files) {
      const models: unknown = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))?.catalog
        ?.config?.models;
      if (!Array.isArray(models)) continue;
      return models
        .filter((m) => typeof m?.id === 'string' && isClaudeModelId(m.id))
        .map((m) => ({
          id: m.id,
          name: typeof m.name === 'string' && m.name ? m.name : m.id,
          main: m.section === 'main',
        }));
    }
  } catch {
    // no catalog yet
  }
  return [];
}

/** A Claude model id, safe to type after /model or pass as --model. */
const isClaudeModelId = (m: string) => /^claude-[a-z0-9-]{1,60}$/.test(m);

/** An alias (opus, …) or a Claude model id, e.g. a new one from the catalog. */
export const isClaudeModel = (m: string) => Object.hasOwn(MODEL_NAMES, m) || isClaudeModelId(m);

export function launchModel(provider: string, model: unknown): string | undefined {
  if (typeof model !== 'string' || !model) return undefined;
  const valid = provider === 'codex' ? codexModels().includes(model) : isClaudeModel(model);
  return valid ? model : undefined;
}

const TAIL_BYTES = 512 * 1024;

/** The models the menu offers (Claude Code's aliases for the latest of each). */
export const MODEL_NAMES: Readonly<Record<string, string>> = {
  fable: 'Fable',
  opus: 'Opus',
  sonnet: 'Sonnet',
  haiku: 'Haiku',
};

/** The model of the transcript's last reply; '' when none is in its last TAIL_BYTES. */
// ponytail: a long run of tool output past TAIL_BYTES hides the model; read further back
// if that shows up.
export function lastModel(transcript: string): string {
  let text: string;
  try {
    const fd = fs.openSync(transcript, 'r');
    try {
      const size = fs.fstatSync(fd).size;
      const len = Math.min(size, TAIL_BYTES);
      const buf = Buffer.alloc(len);
      fs.readSync(fd, buf, 0, len, size - len);
      text = buf.toString('utf-8');
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return '';
  }
  const lines = text.split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!lines[i].includes('"model"')) continue;
    try {
      const r = JSON.parse(lines[i]) as {
        type?: string;
        message?: { model?: unknown };
        payload?: { model?: unknown };
      };
      const model =
        r.type === 'assistant'
          ? r.message?.model
          : r.type === 'turn_context'
            ? r.payload?.model
            : undefined;
      if (typeof model === 'string' && model && model !== '<synthetic>') return model;
    } catch {
      // the tail's cut first line, or not JSON
    }
  }
  return '';
}
