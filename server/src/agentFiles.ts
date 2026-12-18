/**
 * The files an agent's chat can mention with @ (fork feature): those of the folder it works
 * in (a Teammate, its Lead's), as git sees them there (tracked, and untracked but not
 * ignored), else a walk that skips dot folders and build output. Capped.
 */

import { execFile } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';

import type { AgentStateStore } from './agentStateStore.js';
import { transcriptCwd } from './chatTranscript.js';
import type { TerminalSessions } from './terminal/terminalSessions.js';

const MAX_FILES = 20000;
const MAX_DIRS = 5000;
const SKIP = new Set(['node_modules', 'dist', 'build', 'out', 'target', '__pycache__', 'venv']);

// ponytail: Linux /proc; elsewhere the transcript's cwd stands in.
export function processCwd(pid: number | null | undefined): string | undefined {
  try {
    return pid ? fs.readlinkSync(`/proc/${pid}/cwd`) : undefined;
  } catch {
    return undefined;
  }
}

/** The folder an agent works in: its terminal's, else its transcript's; a Teammate with no
 *  terminal of its own works in its Lead's. */
export function agentCwd(
  store: AgentStateStore,
  ptyManager: TerminalSessions | undefined,
  agentId: number,
): string | undefined {
  const agent = store.get(agentId);
  if (!agent) return undefined;
  const ownerId =
    agent.leadAgentId !== undefined && !ptyManager?.get(agentId) ? agent.leadAgentId : agentId;
  const owner = store.get(ownerId) ?? agent;
  return processCwd(ptyManager?.get(ownerId)?.pid) ?? transcriptCwd(owner.jsonlFile);
}

/** The folder's files, relative to it. */
export function listFiles(root: string): Promise<string[]> {
  return new Promise((resolve) => {
    execFile(
      'git',
      ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
      { cwd: root, maxBuffer: 64 * 1024 * 1024, timeout: 5000 },
      (err, stdout) => {
        if (err) return resolve(walk(root));
        resolve([...new Set(stdout.split('\0').filter(Boolean))].slice(0, MAX_FILES));
      },
    );
  });
}

function walk(root: string): string[] {
  const out: string[] = [];
  const stack = [''];
  let dirs = 0;
  while (stack.length > 0 && out.length < MAX_FILES && dirs++ < MAX_DIRS) {
    const rel = stack.pop() as string;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(path.join(root, rel), { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      if (e.name.startsWith('.') || SKIP.has(e.name)) continue;
      const p = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) stack.push(p);
      else if (e.isFile()) out.push(p);
    }
  }
  return out.slice(0, MAX_FILES);
}
