/**
 * Characters the user dresses agents in from the chat window (fork feature):
 * ~/.pixel-agents/agent-looks.json, keyed like roles (session, and a Teammate's name), so a
 * teammate re-adopted after a restart comes back as the character it was given.
 */

import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

import { roleKey } from './agentRoles.js';
import { PIXEL_AGENTS_DIR } from './constants.js';
import { writeJsonAtomic } from './jsonFileWatcher.js';
import type { AgentState } from './types.js';

/** A function, not a constant: tests mock os.homedir after this module loads. */
function looksFile(): string {
  return path.join(os.homedir(), PIXEL_AGENTS_DIR, 'agent-looks.json');
}

let cache: Record<string, number> | null = null;

function looks(): Record<string, number> {
  if (cache) return cache;
  try {
    const parsed: unknown = JSON.parse(fs.readFileSync(looksFile(), 'utf-8'));
    cache = parsed && typeof parsed === 'object' ? (parsed as Record<string, number>) : {};
  } catch {
    cache = {};
  }
  return cache;
}

type Keyed = Pick<AgentState, 'sessionId' | 'agentName'>;

// ponytail: kept as a palette index, so inserting or deleting a character before it
// shifts it (the caller's rosterPick still keeps it in range); remap if that bites.
/** The character the user dressed this agent in, if any. */
export function pickedLook(agent: Keyed): number | undefined {
  return agent.sessionId ? looks()[roleKey(agent)] : undefined;
}

export function savePickedLook(agent: Keyed, palette: number): void {
  if (!agent.sessionId) return;
  const next = { ...looks(), [roleKey(agent)]: palette };
  writeJsonAtomic(looksFile(), next);
  cache = next;
}
