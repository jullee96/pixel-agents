/**
 * An agent's CLI switched (fork feature): Claude Code ↔ Codex in the same folder, seat,
 * character, role and nickname. A conversation can't move between CLIs, so the other one
 * starts with a handoff of the recent conversation (~/.pixel-agents/handoffs/) as its first
 * message, and switching back resumes the session it left there. The sessions are paired in
 * ~/.pixel-agents/agent-switches.json, under each one's id. A Claude agent moved to another
 * account goes the same way when its session began on another login (Claude Code won't
 * resume it there): paired under "claude@<account>".
 */

import { randomUUID } from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

import type { ChatMessage } from '../../core/src/messages.js';
import type { HookProvider } from '../../core/src/provider.js';
import { processCwd } from './agentFiles.js';
import { nicknameOf, roleOf, saveNickname, saveRole } from './agentRoles.js';
import type { AgentRuntime } from './agentRuntime.js';
import type { AgentStateStore } from './agentStateStore.js';
import { readChat } from './chatTranscript.js';
import { accountName, accountOfPid, accountOfSession } from './claudeAccounts.js';
import { PIXEL_AGENTS_DIR } from './constants.js';
import { writeJsonAtomic } from './jsonFileWatcher.js';
import { launchProviderById } from './providers/index.js';
import { launchStandaloneAgent } from './terminal/standaloneAgentLauncher.js';
import type { TerminalSessions } from './terminal/terminalSessions.js';
import type { AgentState } from './types.js';

const HANDOFF_MESSAGES = 80;
const HANDOFF_LINE_CHARS = 300;
/** How long a CLI that names its own sessions (Codex) may take to write its first. */
const SESSION_WAIT_MS = 120_000;

interface SessionRef {
  sessionId: string;
  transcript: string;
}
/** One session's counterparts on each CLI (its own included), by provider id. */
type Pair = Record<string, SessionRef>;

/** Functions, not constants: tests mock os.homedir after this module loads. */
const pixelDir = () => path.join(os.homedir(), PIXEL_AGENTS_DIR);
const pairsFile = () => path.join(pixelDir(), 'agent-switches.json');

function readPairs(): Record<string, Pair> {
  try {
    const parsed: unknown = JSON.parse(fs.readFileSync(pairsFile(), 'utf-8'));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, Pair>) : {};
  } catch {
    return {};
  }
}

/** The sessions paired with this one ({} = none yet). */
export function pairOf(sessionId: string): Pair {
  return { ...readPairs()[sessionId] };
}

/** Pair every session in `pair` with the others, and with `pending` (a session whose CLI
 *  hasn't named it yet), so switching straight back finds its way home. */
export function savePair(pair: Pair, pending?: string): void {
  const all = readPairs();
  for (const ref of Object.values(pair)) all[ref.sessionId] = pair;
  if (pending) all[pending] = pair;
  writeJsonAtomic(pairsFile(), all);
}

/** The recent conversation as Markdown, for the next CLI to read. */
export function handoffMarkdown(
  messages: ChatMessage[],
  from: string,
  cwd: string,
  transcript: string,
): string {
  const lines = [`# 인수인계: ${from} 세션`, '', `- 폴더: ${cwd}`];
  if (transcript) lines.push(`- 원래 대화 기록: ${transcript}`);
  lines.push('', '## 최근 대화', '');
  for (const m of messages.filter((x) => x.role !== 'thinking').slice(-HANDOFF_MESSAGES)) {
    if (m.role === 'tool') {
      lines.push(`- ${m.text.replace(/\s+/g, ' ').slice(0, HANDOFF_LINE_CHARS)}`);
      continue;
    }
    const who =
      m.role === 'user'
        ? '사용자'
        : m.role === 'peer'
          ? `동료 ${m.from ?? ''}`.trim()
          : m.role === 'summary'
            ? '요약'
            : '에이전트';
    lines.push('', `### ${who}${m.timestamp ? ` (${m.timestamp})` : ''}`, '', m.text.trim(), '');
  }
  return `${lines.join('\n')}\n`;
}

/** Write a session's recent conversation for the next session to read; its path. */
function writeHandoff(sessionId: string, transcript: string, from: string, cwd: string): string {
  const file = path.join(
    pixelDir(),
    'handoffs',
    `${new Date().toISOString().replace(/[:.]/g, '-')}-${sessionId.slice(0, 8)}.md`,
  );
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const messages = transcript ? readChat(transcript).messages : [];
  fs.writeFileSync(file, handoffMarkdown(messages, from, cwd, transcript));
  return file;
}

function handoffPrompt(o: {
  file: string;
  from: string;
  back: boolean;
  role: string;
  nickname: string;
  readClaudeMd: boolean;
}): string {
  const parts = [
    o.back
      ? `${o.from}(으)로 잠시 바꿔 일하다 돌아왔어. 그 사이 대화 기록이 ${o.file} 에 있어.`
      : `${o.from}에서 하던 일을 이어받아 줘. 지금까지의 대화 기록이 ${o.file} 에 있어.`,
  ];
  if (o.nickname) parts.push(`너의 이름은 "${o.nickname}"이야.`);
  if (o.role) parts.push(`역할은 "${o.role}"이야.`);
  if (o.readClaudeMd) parts.push('이 폴더의 CLAUDE.md 지침도 따라 줘.');
  parts.push('기록을 읽고 지금 상황을 짧게 정리한 뒤 다음 지시를 기다려 줘.');
  return parts.join(' ');
}

/** Once the agent's session has its own id: at once, or (a CLI that names its own
 *  sessions) when its first transcript is claimed. */
function whenSessionKnown(
  store: AgentStateStore,
  id: number,
  then: (agent: AgentState) => void,
): void {
  const ready = () => {
    const a = store.get(id);
    return a?.jsonlFile ? a : undefined;
  };
  const now = ready();
  if (now) return then(now);
  const started = Date.now();
  const timer = setInterval(() => {
    const a = ready();
    if (!a && store.has(id) && Date.now() - started < SESSION_WAIT_MS) return;
    clearInterval(timer);
    if (a) then(a);
  }, 1000);
  timer.unref?.();
}

export interface SwitchDeps {
  store: AgentStateStore;
  runtime: AgentRuntime;
  ptyManager: TerminalSessions;
  bypassPermissions: boolean;
  /** The seat the agent sits in, for the next one to take. */
  seatId?: string;
}

/** A session to go on from on another CLI, and what its agent wore. */
interface Source {
  model?: string;
  sessionId: string;
  transcript: string;
  provider: HookProvider;
  cwd: string;
  palette?: number;
  role: string;
  nickname: string;
}

/** Fork: the sessions an agent answers for: its own and those paired with it on other CLIs
 *  or accounts (a seat pinned to one finds it on another). */
export function sessionsOf(agent: Pick<AgentState, 'sessionId'>): string[] {
  const ids = Object.values(pairOf(agent.sessionId)).map((ref) => ref.sessionId);
  return [...new Set([agent.sessionId, ...ids])];
}

/**
 * Go on from `src` on `to`: the session it left there before, else a new one, with a
 * handoff of the recent conversation as its first message. `beforeLaunch` runs just
 * before (a switch closes the old agent then, so the seat is free). The new agent's id.
 */
function startOn(
  deps: SwitchDeps,
  src: Source,
  to: HookProvider,
  beforeLaunch?: () => void,
): number | null {
  const { store, runtime, ptyManager } = deps;
  const { role, nickname } = src;
  const pair = pairOf(src.sessionId);
  if (src.transcript) {
    pair[src.provider.id] = { sessionId: src.sessionId, transcript: src.transcript };
  }
  const back = pair[to.id] && fs.existsSync(pair[to.id].transcript) ? pair[to.id] : undefined;
  const file = writeHandoff(src.sessionId, src.transcript, src.provider.displayName, src.cwd);
  const readClaudeMd =
    to.id === 'codex' &&
    fs.existsSync(path.join(src.cwd, 'CLAUDE.md')) &&
    !fs.existsSync(path.join(src.cwd, 'AGENTS.md'));
  // Paired before it starts, under the id it starts with (a CLI that names its own sessions
  // renames it later): the office hears its sessions, and switching straight back finds home.
  const sessionId = back?.sessionId ?? randomUUID();
  savePair(pair, sessionId);

  beforeLaunch?.();
  const id = launchStandaloneAgent(
    { store, runtime, ptyManager, provider: to },
    {
      directoryPath: src.cwd,
      model: src.model,
      bypassPermissions: deps.bypassPermissions,
      palette: src.palette,
      seatId: deps.seatId,
      sessionId,
      resume: back && { ...back, seatId: deps.seatId },
      prompt: handoffPrompt({
        file,
        from: src.provider.displayName,
        back: !!back,
        role,
        nickname,
        readClaudeMd,
      }),
    },
  );
  if (id === null) {
    console.error(`[Pixel Agents] Switch: ${to.displayName} did not start in ${src.cwd}`);
    return null;
  }
  // Shown now; kept once the session has its id (a CLI that names its own has none yet).
  if (role) store.broadcast({ type: 'agentRole', id, role });
  if (nickname) store.broadcast({ type: 'agentNickname', id, nickname });
  // ponytail: a resumed Codex that files a new rollout keeps the old id here, so the next
  // switch away starts fresh instead of resuming; re-pair on its claim if that bites.
  whenSessionKnown(store, id, (next) => {
    if (role) saveRole(next, role);
    if (nickname) saveNickname(next, nickname);
    savePair({ ...pair, [to.id]: { sessionId: next.sessionId, transcript: next.jsonlFile } });
  });
  return id;
}

/**
 * Run the agent on `to` instead: close its terminal, start `to` in its place. The new
 * agent's id, or null when this agent can't switch (no terminal of its own, a Teammate,
 * already on `to`, its folder unknown).
 */
export function switchAgentProvider(
  deps: SwitchDeps,
  agentId: number,
  to: HookProvider,
): number | null {
  const { store, runtime, ptyManager } = deps;
  const agent = store.get(agentId);
  const session = ptyManager.get(agentId);
  if (!agent || !session || agent.agentName || agent.leadAgentId !== undefined) return null;
  const from = launchProviderById(agent.providerId);
  if (from.id === to.id || !ptyManager.isAvailable() || !to.buildLaunchCommand) return null;
  const cwd = processCwd(session.pid) ?? (from.recentSessions ? agent.projectDir : undefined);
  if (!cwd) {
    console.error(`[Pixel Agents] Switch: Agent ${agentId} - its folder is unknown`);
    return null;
  }
  const src: Source = {
    sessionId: agent.sessionId,
    transcript: agent.jsonlFile,
    provider: from,
    cwd,
    palette: agent.palette,
    role: roleOf(agent),
    nickname: nicknameOf(agent, from),
  };
  // Closed first, so the seat is free for the next one.
  const id = startOn(deps, src, to, () => {
    ptyManager.dispose(agentId);
    runtime.closeAgent(agentId);
  });
  if (id !== null) {
    console.log(`[Pixel Agents] Switch: Agent ${agentId} -> Agent ${id} on ${to.displayName}`);
  }
  return id;
}

/**
 * Fork: a seat's session brought back on another CLI than its own (the seat launcher's
 * Codex): the session it left there before, else a new one with a handoff. Its role
 * follows; the nickname and character are the ones picked, else what it had. The new
 * agent's id, or null when that CLI can't start (or one of the session's is already in).
 */
export function resumeOnProvider(
  deps: SwitchDeps,
  resume: { sessionId: string; transcript: string; directoryPath: string; palette?: number },
  from: HookProvider,
  to: HookProvider,
  nickname: string,
  model?: string,
): number | null {
  if (from.id === to.id || !deps.ptyManager.isAvailable() || !to.buildLaunchCommand) return null;
  const running = new Set([...deps.store.values()].flatMap(sessionsOf));
  if (sessionsOf(resume).some((id) => running.has(id))) return null;
  const session = { sessionId: resume.sessionId, jsonlFile: resume.transcript };
  return startOn(
    deps,
    {
      sessionId: resume.sessionId,
      transcript: resume.transcript,
      provider: from,
      cwd: resume.directoryPath,
      palette: resume.palette,
      model,
      role: roleOf(session),
      nickname: nickname || nicknameOf(session, from),
    },
    to,
  );
}

/** Where a Claude session moving to account `to` goes on: itself when it began on `to`
 *  (or its owner is unknown), else the session it left on `to` before, else a new one
 *  (undefined) that a handoff starts. */
export function accountMove(
  pair: Pair,
  owner: string | undefined,
  to: string,
): { handoff: boolean; back?: SessionRef } {
  if (owner === undefined || owner === to) return { handoff: false };
  const back = pair[accountKey(to)];
  return { handoff: true, back: back && fs.existsSync(back.transcript) ? back : undefined };
}

/** A Claude session's slot in its pair, per account. */
export const accountKey = (account: string) => `claude@${account}`;

/**
 * Fork: move a Claude agent to another account (claudeAccounts), in the same folder, seat
 * and character (its role and nickname follow). A session that began on that account is
 * resumed there. One that began on another login can't be (Claude Code refuses to resume
 * it), so it moves as on a CLI switch: the session it left on that account before, else a
 * new one, takes over with a handoff of the recent conversation as its first message. The
 * new agent's id, or null when it can't move (no terminal of its own, a Teammate, not
 * Claude, already there, its folder or transcript unknown).
 */
export function switchAgentAccount(
  deps: SwitchDeps,
  agentId: number,
  accountId: string,
): number | null {
  const { store, runtime, ptyManager } = deps;
  const agent = store.get(agentId);
  const session = ptyManager.get(agentId);
  if (!agent || !session || agent.agentName || agent.leadAgentId !== undefined) return null;
  const claude = launchProviderById(agent.providerId);
  if (claude.id !== 'claude' || accountOfPid(session.pid) === accountId) return null;
  const cwd = processCwd(session.pid);
  if (!cwd || !agent.jsonlFile || !fs.existsSync(agent.jsonlFile)) {
    console.error(`[Pixel Agents] Account: Agent ${agentId} - its session can't be resumed`);
    return null;
  }
  const role = roleOf(agent);
  const nickname = nicknameOf(agent, claude);
  const owner = accountOfSession(agent.jsonlFile);
  const pair = pairOf(agent.sessionId);
  const { handoff, back } = accountMove(pair, owner, accountId);
  let prompt: string | undefined;
  if (handoff && owner !== undefined) {
    pair[accountKey(owner)] = { sessionId: agent.sessionId, transcript: agent.jsonlFile };
    const from = `${accountName(owner)} 계정`;
    prompt = handoffPrompt({
      file: writeHandoff(agent.sessionId, agent.jsonlFile, from, cwd),
      from,
      back: !!back,
      role,
      nickname,
      readClaudeMd: false,
    });
  }
  // Closed first, so the seat is free for the next one.
  ptyManager.dispose(agentId);
  runtime.closeAgent(agentId);
  const self = { sessionId: agent.sessionId, transcript: agent.jsonlFile };
  const resume = handoff ? back : self;
  const id = launchStandaloneAgent(
    { store, runtime, ptyManager, provider: claude },
    {
      directoryPath: cwd,
      bypassPermissions: deps.bypassPermissions,
      palette: agent.palette,
      account: accountId,
      seatId: deps.seatId,
      resume: resume && { ...resume, seatId: deps.seatId },
      prompt,
    },
  );
  if (id === null) return null;
  console.log(
    `[Pixel Agents] Account: Agent ${agentId} -> Agent ${id} on account ${accountId}` +
      (handoff
        ? back
          ? ' (back to its session there, with a handoff)'
          : ' (new session, with a handoff)'
        : ''),
  );
  if (role) store.broadcast({ type: 'agentRole', id, role });
  if (nickname) store.broadcast({ type: 'agentNickname', id, nickname });
  if (handoff) {
    whenSessionKnown(store, id, (next) => {
      if (role) saveRole(next, role);
      if (nickname) saveNickname(next, nickname);
      savePair({
        ...pair,
        [accountKey(accountId)]: { sessionId: next.sessionId, transcript: next.jsonlFile },
      });
    });
  }
  return id;
}

/** Fork: mid-turn, or a Lead whose Teammates (they run in its process) are — moving it now
 *  would cut that work off. */
export function agentBusy(
  agents: Iterable<[number, AgentState]>,
  id: number,
  agent: AgentState,
): boolean {
  const busy = (a: AgentState) => !!a.turnActive || a.activeToolIds.size > 0 || a.permissionSent;
  if (busy(agent)) return true;
  for (const [, a] of agents) if (a.leadAgentId === id && busy(a)) return true;
  return false;
}

/** Agents still to move to the account chosen last (id -> account), once their turn ends. */
const pendingAccount = new Map<number, string>();
let pendingTimer: ReturnType<typeof setInterval> | undefined;

/**
 * Fork: the office's account chip moves every Claude agent with a terminal of its own to
 * `accountId` (Teammates go with their Lead). Idle agents switch now; a busy one (mid-turn,
 * or a Lead whose Teammates are working) waits and is moved by the 5 s poll once it goes idle.
 */
export function switchAllToAccount(
  deps: Omit<SwitchDeps, 'seatId'>,
  seatOf: (agentId: number) => string | undefined,
  accountId: string,
): void {
  pendingAccount.clear();
  for (const [id, agent] of deps.store.entries()) {
    const pid = deps.ptyManager.get(id)?.pid;
    if (!pid || agent.providerId !== 'claude' || agent.agentName) continue;
    if (agent.leadAgentId === undefined && accountOfPid(pid) !== accountId) {
      pendingAccount.set(id, accountId);
    }
  }
  const flush = () => {
    for (const [id, account] of pendingAccount) {
      const agent = deps.store.get(id);
      if (!agent || !deps.ptyManager.get(id)) {
        pendingAccount.delete(id);
        continue;
      }
      if (agentBusy(deps.store.entries(), id, agent)) continue;
      pendingAccount.delete(id);
      switchAgentAccount({ ...deps, seatId: seatOf(id) }, id, account);
    }
    if (pendingAccount.size === 0 && pendingTimer) {
      clearInterval(pendingTimer);
      pendingTimer = undefined;
    }
  };
  flush();
  // ponytail: a 5 s poll for the turn's end; hook the agent's status change if it lags.
  if (pendingAccount.size > 0 && !pendingTimer) pendingTimer = setInterval(flush, 5000);
}

// A new pick supersedes the previous request, even during a long turn.
const modelTimers = new WeakMap<AgentState, ReturnType<typeof setTimeout>>();

export function switchCodexModel(deps: SwitchDeps, agentId: number, model: string): void {
  const { store, runtime, ptyManager } = deps;
  const agent = store.get(agentId);
  if (!agent || agent.providerId !== 'codex' || agent.agentName || agent.leadAgentId !== undefined)
    return;
  clearTimeout(modelTimers.get(agent));
  const deadline = Date.now() + SESSION_WAIT_MS;
  const apply = () => {
    modelTimers.delete(agent);
    const session = ptyManager.get(agentId);
    if (store.get(agentId) !== agent || !session || !ptyManager.isAvailable()) return;
    if (agentBusy(store.entries(), agentId, agent) || (!agent.jsonlFile && Date.now() < deadline)) {
      modelTimers.set(agent, setTimeout(apply, 1500));
      return;
    }
    const cwd = processCwd(session.pid) ?? agent.projectDir;
    if (!cwd || !agent.jsonlFile || !fs.existsSync(agent.jsonlFile)) return;
    const provider = launchProviderById('codex');
    const role = roleOf(agent);
    const nickname = nicknameOf(agent, provider);
    const resume = { sessionId: agent.sessionId, transcript: agent.jsonlFile, seatId: deps.seatId };
    ptyManager.dispose(agentId);
    runtime.closeAgent(agentId);
    const id = launchStandaloneAgent(
      { store, runtime, ptyManager, provider },
      {
        directoryPath: cwd,
        bypassPermissions: deps.bypassPermissions,
        palette: agent.palette,
        model,
        resume,
      },
    );
    if (id === null) return;
    if (role) store.broadcast({ type: 'agentRole', id, role });
    if (nickname) store.broadcast({ type: 'agentNickname', id, nickname });
  };
  apply();
}
