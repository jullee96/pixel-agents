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

export function launchModel(provider: string, model: unknown): string | undefined {
  if (typeof model !== 'string' || !model) return undefined;
  const valid =
    provider === 'codex' ? codexModels().includes(model) : Object.hasOwn(MODEL_NAMES, model);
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
