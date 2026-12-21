/**
 * Roles and nicknames the user gives agents (fork feature): ~/.pixel-agents/agent-roles.json
 * and agent-nicknames.json, keyed by session and, for a Teammate sharing its Lead's session,
 * its name.
 */

import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

import type { HookProvider } from '../../core/src/provider.js';
import type { AgentStateStore } from './agentStateStore.js';
import { PIXEL_AGENTS_DIR } from './constants.js';
import { writeJsonAtomic } from './jsonFileWatcher.js';
import type { AgentState } from './types.js';

type Keyed = Pick<AgentState, 'sessionId' | 'agentName'>;

export function roleKey(agent: Keyed): string {
  return `${agent.sessionId}#${agent.agentName ?? ''}`;
}

/** One line of text per agent, kept in ~/.pixel-agents/<file>. */
function agentTexts(file: string, maxChars: number) {
  // A function, not a constant: tests mock os.homedir after this module loads.
  const filePath = () => path.join(os.homedir(), PIXEL_AGENTS_DIR, file);
  let cache: Record<string, string> | null = null;
  const all = (): Record<string, string> => {
    if (cache) return cache;
    try {
      const parsed: unknown = JSON.parse(fs.readFileSync(filePath(), 'utf-8'));
      cache = parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
    } catch {
      cache = {};
    }
    return cache;
  };
  return {
    of: (agent: Keyed): string => all()[roleKey(agent)] ?? '',
    /** Every saved text by key, oldest first (a key keeps its place when it changes). */
    entries: (): Array<[string, string]> => Object.entries(all()),
    /** Saves (or with '' clears) the text; returns it as stored. */
    save(agent: Keyed, text: string): string {
      const clean = text.replace(/\s+/g, ' ').trim().slice(0, maxChars);
      const next = { ...all() };
      if (clean) next[roleKey(agent)] = clean;
      else delete next[roleKey(agent)];
      writeJsonAtomic(filePath(), next);
      cache = next;
      return clean;
    },
  };
}

const roles = agentTexts('agent-roles.json', 60);
const nicknames = agentTexts('agent-nicknames.json', 30);

export const roleOf = roles.of;

/** Fork: the name last given to an agent in each role, by role (a seat shows it while
 *  that agent is away). Later saves win: a key keeps its place, so this is "newest key". */
export function nicknamesByRole(): Record<string, string> {
  const roleByKey = new Map(roles.entries());
  const out: Record<string, string> = {};
  for (const [key, nickname] of nicknames.entries()) {
    const role = roleByKey.get(key);
    if (role && nickname) out[role] = nickname;
  }
  return out;
}
export const saveRole = roles.save;
export const saveNickname = nicknames.save;

/** The name an agent goes by: the user's nickname for it, else the session's own name (its
 *  /rename), which a Teammate sharing its Lead's session does not take. '' = none. */
export function nicknameOf(
  agent: Keyed & Pick<AgentState, 'jsonlFile'>,
  provider: Pick<HookProvider, 'sessionName'> | null | undefined,
): string {
  return (
    nicknames.of(agent) || (agent.agentName ? '' : (provider?.sessionName?.(agent.jsonlFile) ?? ''))
  );
}

/** One agentRole message per agent that has a role (a client's connect). */
export function agentRoleMessages(store: AgentStateStore) {
  const out: Array<{ type: 'agentRole'; id: number; role: string }> = [];
  for (const [id, agent] of store) {
    const role = roleOf(agent);
    if (role) out.push({ type: 'agentRole', id, role });
  }
  return out;
}

/** One agentNickname message per agent that has a nickname (a client's connect). */
export function agentNicknameMessages(
  store: AgentStateStore,
  provider: Pick<HookProvider, 'sessionName'> | null | undefined,
) {
  const out: Array<{ type: 'agentNickname'; id: number; nickname: string }> = [];
  for (const [id, agent] of store) {
    const nickname = nicknameOf(agent, provider);
    if (nickname) out.push({ type: 'agentNickname', id, nickname });
  }
  return out;
}

/** What the agent is told when the user gives it a role. */
export function roleNotice(role: string): string {
  return `앞으로 너의 역할은 "${role}"이야. 이 역할에 맞게 일해 줘. 알겠으면 한 줄로만 답해 줘.`;
}
