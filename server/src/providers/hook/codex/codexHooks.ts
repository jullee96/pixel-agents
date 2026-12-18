/**
 * Our hooks in Codex's hooks.json ($CODEX_HOME, else ~/.codex), which has the
 * same shape as Claude's: { hooks: { <Event>: [{ hooks: [{ type, command,
 * timeout }] }] } }. Merged with whatever the user has, never replacing it:
 * install and uninstall only add or remove the hooks whose command runs our
 * script (isOurHookCommand), the user's original is backed up once before our
 * first write, and a file that can't be read safely is never written.
 */

import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { isDeepStrictEqual } from 'util';

import { isRecord } from '../../../../../core/src/isRecord.js';
import { bundledScriptPath } from '../claude/bundledScripts.js';
import { isOurHookCommand } from '../claude/claudeHookEntries.js';
import {
  CLAUDE_HOOK_SCRIPT_NAME,
  SETTINGS_BACKUP_SUFFIX,
  SETTINGS_FRESH_FILE_MODE,
  SETTINGS_TMP_SUFFIX,
} from '../claude/constants.js';

/** The events we ask Codex for. Tools and turns are read from its transcript;
 *  an approval prompt is the one thing the transcript can't show, and
 *  SessionEnd closes an agent started outside the office. */
export const CODEX_HOOK_EVENTS = ['PermissionRequest', 'SessionEnd'] as const;

/** Codex's own folder: $CODEX_HOME, else ~/.codex. */
export function codexHome(): string {
  return process.env.CODEX_HOME || path.join(os.homedir(), '.codex');
}

export function codexHooksPath(): string {
  return path.join(codexHome(), 'hooks.json');
}

/** Our entry: the bundled hook script (shared with Claude), told it runs for
 *  Codex, so it posts to /api/hooks/codex. */
export function makeCodexHookEntry(): { hooks: Array<Record<string, unknown>> } {
  const script = bundledScriptPath(CLAUDE_HOOK_SCRIPT_NAME);
  return { hooks: [{ type: 'command', command: `node "${script}" codex`, timeout: 5 }] };
}

type Groups = unknown[];

function isOurHook(hook: unknown): boolean {
  return isRecord(hook) && typeof hook.command === 'string' && isOurHookCommand(hook.command);
}

/** The file as it is: its text (null when missing) and its content. Throws,
 *  before anything is written, on content we can't merge into. */
function readHooksFile(): { raw: string | null; config: Record<string, unknown> } {
  const file = codexHooksPath();
  let raw: string | null = null;
  try {
    raw = fs.readFileSync(file, 'utf-8');
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
  }
  if (raw === null || raw.trim() === '') return { raw, config: {} };
  let config: unknown;
  try {
    config = JSON.parse(raw);
  } catch (e) {
    throw new Error(`Couldn't parse ${file}; Codex hooks left as they are`, { cause: e });
  }
  if (!isRecord(config) || (config.hooks !== undefined && !isRecord(config.hooks))) {
    throw new Error(`${file} is not a hooks object; Codex hooks left as they are`);
  }
  for (const [event, groups] of Object.entries(config.hooks ?? {})) {
    if (!Array.isArray(groups)) {
      throw new Error(`${file}: hooks.${event} is not a list; Codex hooks left as they are`);
    }
  }
  return { raw, config };
}

/** `hooks` without any hook of ours. A group our removal empties goes, and
 *  an event our removal leaves with no groups; everything else is kept as is. */
function withoutOurs(hooks: Record<string, Groups>): Record<string, Groups> {
  const out: Record<string, Groups> = {};
  for (const [event, groups] of Object.entries(hooks)) {
    const kept: Groups = [];
    for (const group of groups) {
      const list = isRecord(group) && Array.isArray(group.hooks) ? group.hooks : null;
      if (!list?.some(isOurHook)) {
        kept.push(group);
        continue;
      }
      const rest = list.filter((hook) => !isOurHook(hook));
      if (rest.length > 0) kept.push({ ...(group as Record<string, unknown>), hooks: rest });
    }
    if (kept.length > 0 || groups.length === 0) out[event] = kept;
  }
  return out;
}

function hooksOf(config: Record<string, unknown>): Record<string, Groups> {
  return (config.hooks ?? {}) as Record<string, Groups>;
}

/** Write `next` over the file, whose text was `raw` and content `before`:
 *  the user's original is backed up once first (never a file holding nothing
 *  but our own hooks: that backup would pass our output off as theirs), then
 *  an atomic tmp + rename keeps the file's mode. */
function writeHooksFile(
  next: Record<string, unknown>,
  raw: string | null,
  before: Record<string, unknown>,
): void {
  const file = codexHooksPath();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  let mode = SETTINGS_FRESH_FILE_MODE;
  if (raw !== null) {
    mode = fs.statSync(file).mode & 0o777;
    const hooks = hooksOf(before);
    const onlyOurs =
      Object.keys(before).every((key) => key === 'hooks') &&
      Object.values(hooks).some((groups) => groups.length > 0) &&
      Object.keys(withoutOurs(hooks)).length === 0;
    if (!onlyOurs) {
      try {
        fs.writeFileSync(file + SETTINGS_BACKUP_SUFFIX, raw, { flag: 'wx', mode });
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
      }
    }
  }
  const tmp = file + SETTINGS_TMP_SUFFIX;
  fs.writeFileSync(tmp, JSON.stringify(next, null, 2) + '\n', { mode });
  fs.renameSync(tmp, file);
}

/** Add our hook to each of CODEX_HOOK_EVENTS (and take it off any other
 *  event an older version used). Writes only when that changes the file. */
export function installCodexHooks(): void {
  const { raw, config } = readHooksFile();
  const hooks = withoutOurs(hooksOf(config));
  for (const event of CODEX_HOOK_EVENTS)
    hooks[event] = [...(hooks[event] ?? []), makeCodexHookEntry()];
  const next = { ...config, hooks };
  if (!isDeepStrictEqual(next, config)) writeHooksFile(next, raw, config);
}

/** Remove every hook of ours, leaving the user's. */
export function uninstallCodexHooks(): void {
  const { raw, config } = readHooksFile();
  if (!isRecord(config.hooks)) return;
  const next = { ...config, hooks: withoutOurs(hooksOf(config)) };
  if (!isDeepStrictEqual(next, config)) writeHooksFile(next, raw, config);
}

/** Whether any of our hooks is in the file (false when it can't be read). */
export function areCodexHooksInstalled(): boolean {
  try {
    return Object.values(hooksOf(readHooksFile().config)).some((groups) =>
      groups.some(
        (group) => isRecord(group) && Array.isArray(group.hooks) && group.hooks.some(isOurHook),
      ),
    );
  } catch {
    return false;
  }
}
