import * as os from 'os';

import type { StateAdapter } from '../../core/src/adapter.js';
import type { ChatMessage, ClaudeLogin } from '../../core/src/messages.js';
import { repeatFor, rosterPick } from '../../core/src/paletteUtils.js';
import type { HookProvider } from '../../core/src/provider.js';
import { resendAgentActivity } from './agentActivityResend.js';
import { buildAgentDiagnostics } from './agentDiagnostics.js';
import { agentCwd, listFiles } from './agentFiles.js';
import { savePickedLook } from './agentLooks.js';
import {
  claudeModels,
  codexModels,
  isClaudeModel,
  lastModel,
  launchModel,
  MODEL_NAMES,
} from './agentModel.js';
import {
  agentNicknameMessages,
  agentRoleMessages,
  nicknameOf,
  roleNotice,
  saveNickname,
  saveRole,
} from './agentRoles.js';
import type { AgentRuntime } from './agentRuntime.js';
import type { AgentStateStore } from './agentStateStore.js';
import {
  resumeOnProvider,
  sessionsOf,
  switchAgentAccount,
  switchAgentProvider,
  switchAllToAccount,
  switchCodexModel,
} from './agentSwitch.js';
import type { LoadedAssets, LoadedCharacterSprites, LoadedPetSprites } from './assetLoader.js';
import { cardOrderMessage, saveCardOrder } from './cardOrder.js';
import {
  characterProfilesLoadedMessage,
  handleCharacterProfilesClientMessage,
  refusedSaveAnswer,
} from './characterProfilesPersistence.js';
import {
  CHAT_SUBMIT_DELAY_MS,
  chatInputBytes,
  permissionPromptFrom,
  QUESTION_KEY_GAP_MS,
  questionKeys,
  readChat,
  sessionIdOfPid,
  transcriptCwd,
} from './chatTranscript.js';
import {
  accountEnv,
  accountOfPid,
  addAccount,
  claudeAccountsMessage,
  currentAccount,
  renameAccount,
  setCurrentAccount,
  startLogin,
  submitLoginCode,
} from './claudeAccounts.js';
import {
  getHooksConsent,
  getHooksEnabled,
  readConfig,
  setHooksEnabled,
  writeConfig,
} from './configPersistence.js';
import { MAX_CHARACTER_REPEAT, TERMINAL_REQUIRES_TOKEN_REASON } from './constants.js';
import {
  conversationLimitsFrom,
  conversationQueryFrom,
  listConversations,
  liveSessions,
  recordConversationLooks,
  resumeRequest,
  searchConversations,
} from './conversations.js';
import { readAgentDay } from './dailyDigest.js';
import {
  handleDirectoryClientMessage,
  type HostDirectoryEntry,
  listDirectories,
} from './directories.js';
import { collectDirectorySuggestions } from './directorySuggestions.js';
import { hostDirectory } from './hostDirectory.js';
import { readLayoutFromFile, writeLayoutToFile } from './layoutPersistence.js';
import { orgMessage, saveOrg } from './org.js';
import { getPaletteCount } from './paletteAssigner.js';
import { queryClaudeCommands } from './providers/hook/claude/claudeUsagePoll.js';
import type { ConsentEffects } from './providers/hook/consentExecutor.js';
import { applyConsentChoice } from './providers/hook/consentExecutor.js';
import { hooksConsentRequest } from './providers/hook/consentGate.js';
import {
  claudeProvider,
  codexProvider,
  hookProviderById,
  hookProviders,
  launchProviderById,
} from './providers/index.js';
import { recentCharactersMessage, recordCharacterUse } from './recentCharacters.js';
import { launchStandaloneAgent } from './terminal/standaloneAgentLauncher.js';
import type { TerminalSession, TerminalSessions } from './terminal/terminalSessions.js';
import { getHookProvider } from './transcriptParser.js';
import type { AgentState } from './types.js';
import { applyUsageBridgeChoice, pollClaudeUsage, usageSnapshotMessages } from './usageLimits.js';
import { youtubePlaylistVideoIds, youtubeSignOut, youtubeState } from './youtube.js';

type WsSend = (message: Record<string, unknown>) => void;

/** Async hook toggle side effect (install/uninstall + script copy). Provided by cli.ts. */
export type SetHooksEnabledSideEffect = (
  providerId: string,
  enabled: boolean,
) => Promise<void> | void;

/**
 * Reload server-side assets after an external-asset-directory change and
 * re-broadcast the updated sprites to the requesting client. Provided by cli.ts,
 * which owns the dist root needed to re-run the loaders.
 */
export type ReloadAssetsSideEffect = (send: WsSend) => Promise<void> | void;

/** Cached assets loaded at server startup. Sent to each WebSocket client on webviewReady. */
export interface AssetCache {
  characters: LoadedCharacterSprites;
  pets: LoadedPetSprites | null;
  floorTiles: string[][][] | null;
  wallTiles: string[][][][] | null;
  carpetTiles: string[][][][] | null;
  furniture: LoadedAssets | null;
  defaultLayout: Record<string, unknown> | null;
}

export interface ClientMessageContext {
  store: AgentStateStore;
  runtime?: AgentRuntime;
  cache: AssetCache | null;
  /** Install/uninstall hooks side effect. Needs server url+token known only to cli.ts. */
  onSetHooksEnabled?: SetHooksEnabledSideEffect;
  /** Reload assets after an external-asset-directory change. Needs the dist root, known only to cli.ts. */
  onReloadAssets?: ReloadAssetsSideEffect;
  /**
   * Whether this client may change ANYTHING. An unprivileged client is
   * read-only: it may load and watch the office (`webviewReady`) and every
   * other message is refused at the top of handleClientMessage. Decided
   * per-connection by the transport (wsAuth.standaloneHandshakeVerdict, or the
   * embedded Bearer token); defaults to false so a caller that forgets to pass
   * it gets the safe answer.
   */
  privileged?: boolean;
  /** The package root holding dist/hooks/, from which the Usage Bars toggle
   *  installs the status line bridge. Absent = this host cannot install it. */
  packageRoot?: string;
  /** PTY terminals for standalone-launched agents. Absent in VS Code embedded
   *  mode, where the editor owns terminal lifecycle. */
  ptyManager?: TerminalSessions;
}

// ── Setting key constants (mirror adapters/vscode/constants.ts) ──
const KEY_SOUND_ENABLED = 'pixel-agents.soundEnabled';
const KEY_LAST_SEEN_VERSION = 'pixel-agents.lastSeenVersion';
const KEY_ALWAYS_SHOW_LABELS = 'pixel-agents.alwaysShowLabels';
const KEY_GHOST_HEADLESS_AGENTS = 'pixel-agents.ghostHeadlessAgents';
const KEY_WATCH_ALL_SESSIONS = 'pixel-agents.watchAllSessions';
const KEY_HOOKS_INFO_SHOWN = 'pixel-agents.hooksInfoShown';
const KEY_SHOW_AREAS = 'pixel-agents.showAreas';
const KEY_BYPASS_PERMISSIONS = 'pixel-agents.bypassPermissions';
const KEY_SHOW_HOST_DIRECTORIES = 'pixel-agents.showHostDirectories';

/** The provider whose conversations the sidebar lists and resumes: the first
 *  that names them and can launch (HookProvider.conversationTitle). */
const conversationProvider = hookProviders.find(
  (provider) => provider.conversationTitle && provider.buildLaunchCommand,
);

/**
 * This host's own Directory contribution: the directory the server was started
 * from. Gated on ptyManager for the same reason directoriesLoaded is — no
 * ptyManager means VS Code embedded mode, whose adapter contributes its
 * workspace folders instead and must not have this server's cwd added to them.
 */
function hostDirectoriesFor(ctx: ClientMessageContext): HostDirectoryEntry[] {
  return ctx.ptyManager ? [hostDirectory()] : [];
}

/**
 * The host Directories the drawer lists: all of them while the host's Show
 * setting is on, none while it is off (the default). Only the LIST is gated --
 * a launch still names its agent from hostDirectoriesFor, so an agent started
 * in the start directory keeps its name (and its Area mapping) either way, and
 * a hidden start directory becomes something the suggestions can offer.
 */
function shownHostDirectoriesFor(ctx: ClientMessageContext): HostDirectoryEntry[] {
  return ctx.store.getAdapter()?.getSetting(KEY_SHOW_HOST_DIRECTORIES, false)
    ? hostDirectoriesFor(ctx)
    : [];
}

/** The drawer's Directories as this client is sent them (shown host entries + the user's). */
function directoriesMessage(ctx: ClientMessageContext) {
  return {
    type: 'directoriesLoaded',
    directories: listDirectories(shownHostDirectoriesFor(ctx)),
  } as const;
}

/**
 * Where a chat window's message goes (fork feature): the agent's own terminal,
 * else its Lead's (a Teammate running inside the Lead). `blocked` while that
 * terminal shows a permission prompt, where typed keys would pick an answer.
 */
/**
 * The office agent behind each `peer` message's sender (fork feature, for its face in
 * the chat): a teammate by its name in `agent`'s team, else a session (a part lead)
 * whose title is that name. Titles are read once per distinct sender.
 *
 * ponytail: re-reads titles on every chat poll; cache per transcript mtime if it shows.
 */
function withPeerAgents(
  store: AgentStateStore,
  agent: AgentState,
  messages: ChatMessage[],
): ChatMessage[] {
  const found = new Map<string, number | undefined>();
  const idOf = (from: string): number | undefined => {
    if (found.has(from)) return found.get(from);
    let id: number | undefined;
    for (const [aid, a] of store) {
      if (a.agentName === from && (a.leadAgentId === agent.id || a.sessionId === agent.sessionId))
        id = aid;
    }
    if (id === undefined && conversationProvider?.conversationTitle) {
      for (const [aid, a] of store) {
        if (
          !a.agentName &&
          aid !== agent.id &&
          conversationProvider.conversationTitle(a.jsonlFile) === from
        )
          id = aid;
      }
    }
    found.set(from, id);
    return id;
  };
  const bySession = (pid: number): number | undefined => {
    const sessionId = sessionIdOfPid(pid);
    for (const [aid, a] of store) {
      if (sessionId && a.sessionId === sessionId && !a.agentName) return aid;
    }
    return undefined;
  };
  return messages.map((m) => {
    if (m.role !== 'peer' || !m.from) return m;
    const id = (m.fromPid ? bySession(m.fromPid) : undefined) ?? idOf(m.from);
    return id === undefined ? m : { ...m, fromAgentId: id };
  });
}

/** Slash commands per folder, kept a while (each lookup starts a `claude -p`). */
const SLASH_COMMANDS_TTL_MS = 10 * 60_000;
const slashCommandCache = new Map<
  string,
  {
    at: number;
    commands: Promise<Array<{ name: string; description: string; argumentHint?: string }>>;
  }
>();
function slashCommandsFor(cwd: string) {
  const hit = slashCommandCache.get(cwd);
  if (hit && Date.now() - hit.at < SLASH_COMMANDS_TTL_MS) return hit.commands;
  const commands = queryClaudeCommands(cwd);
  slashCommandCache.set(cwd, { at: Date.now(), commands });
  return commands;
}

function chatRoute(
  ctx: ClientMessageContext,
  agentId: number,
): { mode: 'direct' | 'viaLead'; terminal: TerminalSession; blocked: boolean } | null {
  const agent = ctx.store.get(agentId);
  if (!agent || !ctx.ptyManager) return null;
  const own = ctx.ptyManager.get(agentId);
  if (own && !own.hasExited)
    return { mode: 'direct', terminal: own, blocked: agent.permissionSent };
  const lead = agent.leadAgentId !== undefined ? ctx.store.get(agent.leadAgentId) : undefined;
  const leadTerminal = lead ? ctx.ptyManager.get(lead.id) : undefined;
  if (!lead || !leadTerminal || leadTerminal.hasExited) return null;
  return { mode: 'viaLead', terminal: leadTerminal, blocked: lead.permissionSent };
}

/** Fork: a Claude account's login moved on: every office hears it, and once it ended
 *  the accounts (logged in or not) and, logged in, its usage. */
function onClaudeLogin(store: AgentStateStore, m: ClaudeLogin): void {
  store.broadcast({ ...m });
  if (m.state === 'waiting') return;
  // Logged in: new agents start on it (the reason to log it in).
  if (m.state === 'done') setCurrentAccount(m.accountId);
  store.broadcast({ ...claudeAccountsMessage() });
  if (m.state === 'done') {
    void pollClaudeUsage(m.accountId).then((u) => u && store.broadcast({ ...u }));
  }
}

/** Types `text` into an agent's terminal (or relays it through its Lead's) and
 *  submits it; a no-op without a terminal or while a permission prompt is up. */
function typeIntoAgent(
  ctx: ClientMessageContext,
  agentId: number,
  text: string,
  /** Fork: what a Teammate's Lead is told instead of relaying `text` word for word. */
  toLead?: string,
): void {
  const route = chatRoute(ctx, agentId);
  if (!route || route.blocked) return;
  const name = ctx.store.get(agentId)?.agentName ?? 'teammate';
  const typed =
    route.mode === 'viaLead'
      ? (toLead ??
        `Relay this to your teammate "${name}" with SendMessage, word for word:\n${text}`)
      : text;
  route.terminal.write(chatInputBytes(typed));
  setTimeout(() => route.terminal.write('\r'), CHAT_SUBMIT_DELAY_MS);
}

/**
 * Handle incoming ClientMessage from a WebSocket client.
 *
 * In standalone mode, the server is the authority for all state: assets,
 * layout, settings, agents. Assets are loaded once at startup and cached
 * in memory. Each connecting client receives the full state on webviewReady.
 */
export function handleClientMessage(
  msg: Record<string, unknown>,
  send: WsSend,
  ctx: ClientMessageContext,
): void {
  const { store, runtime } = ctx;
  const adapter = store.getAdapter();

  // Tokenless is read-only. Refused HERE, once, rather than per message, so a
  // message type added later is privileged by default instead of open until
  // someone remembers to gate it.
  if (!ctx.privileged && msg.type !== 'webviewReady') {
    refuseReadOnly(msg, send, ctx);
    return;
  }

  switch (msg.type) {
    case 'webviewReady':
      handleWebviewReady(send, ctx);
      break;

    case 'launchAgent': {
      // Standalone can launch: the agent runs in a server-side PTY streamed to
      // the browser drawer (a shell running as the operator -- privileged, like
      // every message past the read-only gate above).
      if (!runtime || !ctx.ptyManager) break;
      // Permission posture is a persisted per-host setting, never a per-launch
      // field: the client sends only where to launch. Every launch comes from a
      // drawer row and carries its Directory's path; no directoryPath falls
      // back to the server cwd (launchStandaloneAgent's own default).
      const picked = rosterPick(msg.palette, getPaletteCount());
      // Fork: the role and model picked in the drawer. The role is told to the agent as its
      // first message, as the menu's role does; an unknown model alias is dropped.
      const role = typeof msg.role === 'string' ? msg.role.trim().slice(0, 60) : '';
      const provider = launchProviderById(msg.providerId);
      const model = launchModel(provider.id, msg.model);
      const nickname = typeof msg.nickname === 'string' ? msg.nickname.trim().slice(0, 30) : '';
      const launched = launchStandaloneAgent(
        {
          store,
          runtime,
          ptyManager: ctx.ptyManager,
          provider,
        },
        {
          directoryPath: msg.directoryPath as string | undefined,
          bypassPermissions: adapter?.getSetting(KEY_BYPASS_PERMISSIONS, false) ?? false,
          palette: picked,
          model,
          prompt: role
            ? (nickname ? '너의 이름은 ' + JSON.stringify(nickname) + '이야. ' : '') +
              roleNotice(role)
            : undefined,
        },
      );
      // A roster pick moves to the front of every office's roster, once an
      // agent wears it: a launch that failed (no PTY, no command) records nothing.
      if (launched === null) break;
      const launchedAgent = store.get(launched);
      if (nickname && launchedAgent) {
        saveNickname(launchedAgent, nickname);
        store.broadcast({ type: 'agentNickname', id: launched, nickname });
      }
      if (role && launchedAgent) {
        store.broadcast({ type: 'agentRole', id: launched, role: saveRole(launchedAgent, role) });
      }
      // Fork: seats show the name last given in each role (orgMessage's seatNames).
      if (nickname || role) store.broadcast(orgMessage());
      const recent = recordCharacterUse(picked);
      if (recent) store.broadcast(recent);
      break;
    }

    case 'requestConversations': {
      if (!ctx.ptyManager || !conversationProvider) break;
      send({
        type: 'conversationsLoaded',
        directories: listConversations(
          listDirectories(shownHostDirectoriesFor(ctx)),
          conversationProvider,
          liveSessions(store),
          conversationLimitsFrom(msg.limits),
        ),
      });
      break;
    }

    case 'searchConversations': {
      if (!ctx.ptyManager || !conversationProvider) break;
      const query = conversationQueryFrom(msg);
      if (!query) break;
      send({
        type: 'conversationSearchResults',
        ...query,
        ...searchConversations(
          listDirectories(shownHostDirectoriesFor(ctx)),
          conversationProvider,
          liveSessions(store),
          query,
        ),
      });
      break;
    }

    case 'resumeConversation': {
      if (!runtime || !ctx.ptyManager || !conversationProvider) break;
      const resume = resumeRequest(store, conversationProvider, msg);
      if (!resume) break;
      // Fork (seat launcher): the character and name picked for it, and the CLI to go on
      // in (another than its own goes on from a handoff, as a switch does).
      const picked = rosterPick(msg.palette, getPaletteCount());
      const nickname = typeof msg.nickname === 'string' ? msg.nickname.trim().slice(0, 30) : '';
      const to = launchProviderById(msg.providerId);
      const bypassPermissions = adapter?.getSetting(KEY_BYPASS_PERMISSIONS, false) ?? false;
      let launched: number | null;
      if (to.id !== conversationProvider.id) {
        launched = resumeOnProvider(
          {
            store,
            runtime,
            ptyManager: ctx.ptyManager,
            bypassPermissions,
            seatId: resume.look?.seatId,
          },
          { ...resume, palette: picked ?? resume.look?.palette },
          conversationProvider,
          to,
          nickname,
          launchModel(to.id, msg.model),
        );
      } else {
        // Saved first: the office hears an agent's nickname when it comes in.
        if (nickname) saveNickname({ sessionId: resume.sessionId }, nickname);
        launched = launchStandaloneAgent(
          { store, runtime, ptyManager: ctx.ptyManager, provider: conversationProvider },
          {
            directoryPath: resume.directoryPath,
            bypassPermissions,
            palette: picked ?? resume.look?.palette,
            resume: {
              sessionId: resume.sessionId,
              transcript: resume.transcript,
              seatId: resume.look?.seatId,
            },
          },
        );
      }
      const recent = launched === null ? null : recordCharacterUse(picked);
      if (recent) store.broadcast(recent);
      break;
    }

    case 'requestChat': {
      const agent = store.get(msg.agentId as number);
      if (!agent) break;
      const route = chatRoute(ctx, agent.id);
      const chat = readChat(agent.jsonlFile);
      // Fork: a permission wait counts only while its prompt is really on screen (a long
      // tool run is not one); the prompt's choices go to the chat to answer there.
      void (async () => {
        const replay =
          route?.blocked && !chat.question ? await route.terminal.replay().catch(() => null) : null;
        const prompt = replay ? permissionPromptFrom(replay.data) : null;
        send({
          type: 'chatLoaded',
          agentId: agent.id,
          messages: withPeerAgents(store, agent, chat.messages),
          send: route?.mode ?? 'none',
          blocked: !!route?.blocked && (!!prompt || !!chat.question),
          ...(chat.question ? { question: chat.question } : {}),
          ...(prompt ? { permission: prompt } : {}),
        });
      })();
      break;
    }

    case 'requestDailyDigest': {
      const ids = Array.isArray(msg.agentIds) ? (msg.agentIds as unknown[]) : [];
      const agents = ids.flatMap((id) => {
        const agent = typeof id === 'number' ? store.get(id) : undefined;
        return agent ? [{ agentId: agent.id, ...readAgentDay(agent.jsonlFile) }] : [];
      });
      send({ type: 'dailyDigest', agents });
      break;
    }

    case 'requestSlashCommands': {
      const agent = store.get(msg.agentId as number);
      if (!agent) break;
      // Claude Code's commands; another CLI's agent gets none.
      if (agent.providerId && agent.providerId !== claudeProvider.id) {
        send({ type: 'slashCommands', agentId: agent.id, commands: [] });
        break;
      }
      const cwd = transcriptCwd(agent.jsonlFile) ?? os.homedir();
      void slashCommandsFor(cwd).then((commands) =>
        send({ type: 'slashCommands', agentId: agent.id, commands }),
      );
      break;
    }

    case 'answerPermission': {
      // The choice's digit, typed into the terminal showing the prompt, and only while it shows.
      const route = chatRoute(ctx, msg.agentId as number);
      const choice = msg.choice as number;
      if (!route || !Number.isInteger(choice) || choice < 1 || choice > 9) break;
      void route.terminal
        .replay()
        .then((r) => {
          const prompt = permissionPromptFrom(r.data);
          if (prompt && choice <= prompt.options.length) route.terminal.write(String(choice));
        })
        .catch(() => undefined);
      break;
    }

    case 'answerQuestion': {
      // Only into the agent's own terminal, and only while that question is the one up.
      const agent = store.get(msg.agentId as number);
      const terminal = agent && ctx.ptyManager?.get(agent.id);
      if (!agent || !terminal || terminal.hasExited) break;
      const pending = readChat(agent.jsonlFile).question;
      if (!pending || pending.toolUseId !== msg.toolUseId) break;
      const keys = questionKeys(pending.questions, msg.answers);
      keys?.forEach((key, i) => setTimeout(() => terminal.write(key), i * QUESTION_KEY_GAP_MS));
      break;
    }

    case 'sendChat': {
      const text = typeof msg.text === 'string' ? msg.text.trim() : '';
      if (text) typeIntoAgent(ctx, msg.agentId as number, text);
      break;
    }

    case 'setAgentRole': {
      const agent = store.get(msg.agentId as number);
      if (!agent || typeof msg.role !== 'string') break;
      const role = saveRole(agent, msg.role);
      store.broadcast({ type: 'agentRole', id: agent.id, role });
      store.broadcast(orgMessage()); // seat names follow roles
      if (role && msg.notify === true) typeIntoAgent(ctx, agent.id, roleNotice(role));
      break;
    }

    case 'setAgentNickname': {
      // Fork: the name the agent goes by, set from its chat window's header.
      const agent = store.get(msg.agentId as number);
      if (!agent || typeof msg.nickname !== 'string') break;
      saveNickname(agent, msg.nickname);
      const nickname = nicknameOf(agent, getHookProvider());
      store.broadcast({ type: 'agentNickname', id: agent.id, nickname });
      store.broadcast(orgMessage()); // seat names follow nicknames
      break;
    }

    case 'requestAgentFiles': {
      // Fork: the chat's @ menu: the files of the folder the agent works in.
      const agentId = msg.agentId as number;
      const root = agentCwd(store, ctx.ptyManager, agentId);
      if (!root) send({ type: 'agentFiles', agentId, root: '', files: [] });
      else void listFiles(root).then((files) => send({ type: 'agentFiles', agentId, root, files }));
      break;
    }

    case 'interruptAgent': {
      // Fork: the agent menu's "rest": Esc into its own terminal (the CLI stops its turn),
      // or, for a Teammate, a word to stop through its Lead.
      const agentId = msg.agentId as number;
      const own = ctx.ptyManager?.get(agentId);
      if (own && !own.hasExited) own.write('\x1b');
      else typeIntoAgent(ctx, agentId, '하던 작업을 멈추고 쉬어 줘. 알겠으면 한 줄로만 답해 줘.');
      break;
    }

    case 'switchAgentProvider': {
      // Fork: run an agent on the other CLI, from its menu in the office.
      if (!runtime || !ctx.ptyManager) break;
      const agentId = msg.agentId as number;
      switchAgentProvider(
        {
          store,
          runtime,
          ptyManager: ctx.ptyManager,
          bypassPermissions: adapter?.getSetting(KEY_BYPASS_PERMISSIONS, false) ?? false,
          seatId: adapter?.loadSeats()[String(agentId)]?.seatId,
        },
        agentId,
        launchProviderById(msg.providerId),
      );
      break;
    }

    case 'requestAgentModel': {
      // Fork: the agent menu shows the model of its last reply.
      const agentId = msg.agentId as number;
      const agent = store.get(agentId);
      const transcript = agent?.jsonlFile;
      // Claude's list is the one Claude Code keeps for the account the agent runs on
      // (agentId 0, a launch to come: the current account).
      const account =
        agent?.providerId === 'claude'
          ? accountOfPid(ctx.ptyManager?.get(agentId)?.pid)
          : undefined;
      send({
        type: 'agentModel',
        agentId,
        model: transcript ? lastModel(transcript) : '',
        ...(agentId === 0 || agent?.providerId === 'codex' ? { codexModels: codexModels() } : {}),
        ...(agentId === 0 || agent?.providerId === 'claude'
          ? {
              claudeModels: claudeModels(accountEnv(account ?? currentAccount()).CLAUDE_CONFIG_DIR),
            }
          : {}),
      });
      break;
    }

    case 'setAgentModel': {
      // Fork: the agent menu's model pick. A Claude agent's own terminal takes /model; a
      // Teammate's model is its Lead's to pick (it starts it), so the Lead is asked.
      const agentId = msg.agentId as number;
      const model = msg.model as string;
      const agent = store.get(agentId);
      if (agent?.providerId === 'codex') {
        if (runtime && ctx.ptyManager && launchModel('codex', model)) {
          switchCodexModel(
            {
              store,
              runtime,
              ptyManager: ctx.ptyManager,
              bypassPermissions: adapter?.getSetting(KEY_BYPASS_PERMISSIONS, false) ?? false,
              seatId: adapter?.loadSeats()[String(agentId)]?.seatId,
            },
            agentId,
            model,
          );
        }
        break;
      }
      if (!agent || typeof model !== 'string' || !isClaudeModel(model)) break;
      const teammate = agent.leadAgentId !== undefined && !ctx.ptyManager?.get(agentId);
      if (!teammate && agent.providerId !== 'claude') break;
      typeIntoAgent(
        ctx,
        agentId,
        `/model ${model}`,
        `팀원 "${agent.agentName ?? ''}"의 모델을 ${MODEL_NAMES[model] ?? model}(으)로 바꿔 줘. ` +
          '팀원 모델은 네가 띄울 때 정하는 것이니, 하던 일이 끊기지 않게 판단해서 다시 띄워 줘.',
      );
      break;
    }

    case 'saveOrg':
      // Fork: the setup wizard's organization (or "later").
      store.broadcast(saveOrg(msg.org));
      break;

    case 'requestClaudeAccounts': {
      // Fork: an agent's menu asks which account each agent runs on (its process's env).
      const agents: Record<string, string> = {};
      for (const [id, agent] of store.entries()) {
        const account =
          agent.providerId === 'claude' ? accountOfPid(ctx.ptyManager?.get(id)?.pid) : undefined;
        if (account) agents[String(id)] = account;
      }
      send({ ...claudeAccountsMessage(), agents });
      break;
    }

    case 'setClaudeAccount': {
      // Fork: the account Claude agents run on (claudeAccounts): new ones start on it, and
      // the ones up move to it (at rest now, mid-turn once the turn ends); its usage read now.
      if (!setCurrentAccount(msg.accountId as string)) break;
      store.broadcast({ ...claudeAccountsMessage() });
      if (runtime && ctx.ptyManager) {
        switchAllToAccount(
          {
            store,
            runtime,
            ptyManager: ctx.ptyManager,
            bypassPermissions: adapter?.getSetting(KEY_BYPASS_PERMISSIONS, false) ?? false,
          },
          (id) => adapter?.loadSeats()[String(id)]?.seatId,
          currentAccount(),
        );
      }
      void pollClaudeUsage(currentAccount()).then((m) => m && store.broadcast({ ...m }));
      break;
    }

    case 'addClaudeAccount': {
      // Fork: a new account, and its login at once (the office shows the page to open).
      const account = addAccount(String(msg.name ?? ''));
      if (!account) break;
      store.broadcast({ ...claudeAccountsMessage() });
      startLogin(account.id, (m) => onClaudeLogin(store, m));
      break;
    }

    case 'renameClaudeAccount':
      if (renameAccount(msg.accountId as string, String(msg.name ?? ''))) {
        store.broadcast({ ...claudeAccountsMessage() });
      }
      break;

    case 'loginClaudeAccount':
      startLogin(msg.accountId as string, (m) => onClaudeLogin(store, m));
      break;

    case 'submitClaudeLoginCode':
      submitLoginCode(msg.accountId as string, String(msg.code ?? ''));
      break;

    case 'switchAgentAccount': {
      // Fork: move an agent to another Claude account, from its menu in the office.
      if (!runtime || !ctx.ptyManager) break;
      const agentId = msg.agentId as number;
      switchAgentAccount(
        {
          store,
          runtime,
          ptyManager: ctx.ptyManager,
          bypassPermissions: adapter?.getSetting(KEY_BYPASS_PERMISSIONS, false) ?? false,
          seatId: adapter?.loadSeats()[String(agentId)]?.seatId,
        },
        agentId,
        msg.accountId as string,
      );
      break;
    }

    case 'setAgentLook': {
      // Fork: dress one agent as another character, picked from its chat window's face.
      const agent = store.get(msg.agentId as number);
      const palette = rosterPick(msg.palette, getPaletteCount());
      if (!agent || palette === undefined || palette === agent.palette) break;
      const others = [...store.values()].filter((a) => a.id !== agent.id);
      agent.palette = palette;
      agent.repeat = Math.min(repeatFor(palette, others), MAX_CHARACTER_REPEAT);
      savePickedLook(agent, palette);
      store.persist();
      store.broadcast({ type: 'agentLook', id: agent.id, palette, repeat: agent.repeat });
      break;
    }

    case 'requestYoutube':
      void youtubeState().then((state) => send({ type: 'youtubeState', ...state }));
      break;

    case 'youtubeSignOut':
      youtubeSignOut();
      void youtubeState().then((state) => send({ type: 'youtubeState', ...state }));
      break;

    case 'requestYoutubePlaylist': {
      const playlistId = typeof msg.playlistId === 'string' ? msg.playlistId : '';
      if (!playlistId) break;
      youtubePlaylistVideoIds(playlistId).then(
        (videoIds) => send({ type: 'youtubePlaylistItems', playlistId, videoIds }),
        (err: Error) =>
          send({ type: 'youtubePlaylistItems', playlistId, videoIds: [], error: err.message }),
      );
      break;
    }

    case 'closeAgent': {
      // Two shapes now: a PTY-backed agent we launched (kill the process -- the
      // counterpart of VS Code's terminalRef.dispose()), or an external agent we
      // merely observed (dismiss the file so the scanner doesn't re-adopt it,
      // then remove). removeAgent fires agentRemoved, which httpServer maps to
      // an agentClosed broadcast.
      const id = msg.id as number;
      const agent = store.get(id);
      if (agent && runtime) {
        // dispose() is a no-op for agents with no terminal, so this is safe for
        // both shapes. The PTY's onExit handler does the store cleanup for
        // PTY-backed agents; do it here too so external agents (and a PTY that
        // never exits) are still removed promptly.
        ctx.ptyManager?.dispose(id);
        runtime.closeAgent(id);
      }
      break;
    }

    case 'requestDiagnostics':
      // Point-to-point reply to the requesting socket (NOT a broadcast).
      send({ type: 'agentDiagnostics', agents: buildAgentDiagnostics(store) });
      break;

    case 'saveLayout':
      if (msg.layout) {
        // A /ws client's save: the VS Code panel learns of it through its layout
        // watcher (the standalone server has none), so don't silence it.
        writeLayoutToFile(msg.layout as Record<string, unknown>, { reportToWatchers: true });
      }
      break;

    case 'saveCharacterProfiles':
      // Shared with the VS Code adapter. A save that lands is broadcast to every office
      // (each draws agents from the profiles); a refused one is answered to this client.
      handleCharacterProfilesClientMessage(msg, {
        broadcast: (message) => store.broadcast(message),
        reply: send,
        store,
        sharedRefsChanged: () => {
          store.broadcast(directoriesMessage(ctx));
          store.broadcast(recentCharactersMessage());
        },
      });
      break;

    case 'saveAgentSeats':
      if (msg.seats) {
        const seats = msg.seats as Record<
          string,
          { palette?: number; repeat?: number; seatId?: string }
        >;
        // The server owns an agent's look: it picks one when the agent is
        // created (random pick, roster or Directory pick, a teammate inherits its lead's).
        // A seat save only fills in a look the agent doesn't have yet — a
        // reconnecting browser saves back the looks it had before, and those
        // must not overwrite the server's. Validate ranges to keep a remote
        // client (or a hand-edited payload) from storing out-of-range values
        // that would render as a glitch. Palette ceiling is dynamic: the
        // character profiles plus any char_N.png from external asset dirs.
        const paletteCount = getPaletteCount();
        for (const [idStr, meta] of Object.entries(seats)) {
          const id = Number(idStr);
          const agent = store.get(id);
          if (agent && agent.palette === undefined) {
            if (
              meta.palette !== undefined &&
              Number.isInteger(meta.palette) &&
              meta.palette >= 0 &&
              meta.palette < paletteCount
            ) {
              agent.palette = meta.palette;
            }
            if (
              meta.repeat !== undefined &&
              Number.isInteger(meta.repeat) &&
              meta.repeat >= 0 &&
              meta.repeat <= MAX_CHARACTER_REPEAT
            ) {
              agent.repeat = meta.repeat;
            }
          }
        }
        adapter?.saveSeats(seats);
        // Kept per session, so a resumed conversation comes back as it was.
        recordConversationLooks(store, seats);
      }
      break;

    case 'setSoundEnabled':
      adapter?.setSetting(KEY_SOUND_ENABLED, msg.enabled);
      break;

    case 'setLastSeenVersion':
      adapter?.setSetting(KEY_LAST_SEEN_VERSION, msg.version as string);
      break;

    case 'setAlwaysShowLabels':
      adapter?.setSetting(KEY_ALWAYS_SHOW_LABELS, msg.enabled);
      break;

    case 'setGhostHeadlessAgents':
      adapter?.setSetting(KEY_GHOST_HEADLESS_AGENTS, msg.enabled);
      break;

    case 'setWatchAllSessions': {
      const enabled = msg.enabled as boolean;
      adapter?.setSetting(KEY_WATCH_ALL_SESSIONS, enabled);
      if (runtime) runtime.watchAllSessions.current = enabled;
      break;
    }

    case 'setHooksEnabled': {
      const enabled = msg.enabled as boolean;
      // The provider id is echoed by the client, never originated: an unknown
      // id names nothing to install into, so it is dropped like a junk choice.
      const provider = hookProviderById(msg.providerId);
      if (!provider) break;
      void applyHooksPreference(ctx, send, provider, enabled);
      break;
    }

    case 'setUsageBridgeEnabled': {
      // Usage Bars: install (the confirmed disclosure is the consent) or
      // restore the user's status line. Every office hears the outcome.
      const provider = hookProviderById(msg.providerId);
      if (!provider?.usageBridge || typeof msg.enabled !== 'boolean') break;
      void applyUsageBridgeChoice(provider, ctx.packageRoot, msg.enabled).then((status) => {
        if (status.error) send({ ...status });
        else store.broadcast({ ...status });
      });
      break;
    }

    case 'hooksConsentResponse': {
      // Fail-closed on the provider exactly like on the choice: an id naming
      // no registered provider writes nothing.
      const provider = hookProviderById(msg.providerId);
      if (!provider) break;
      void applyConsentChoice(
        provider.id,
        msg.choice,
        standaloneConsentEffects(ctx, send, provider),
      );
      break;
    }

    case 'setHooksInfoShown':
      adapter?.setSetting(KEY_HOOKS_INFO_SHOWN, true);
      break;

    case 'addExternalAssetDirectory': {
      const newPath = msg.path as string | undefined;
      if (!newPath) break;
      const cfg = readConfig();
      if (!cfg.externalAssetDirectories.includes(newPath)) {
        cfg.externalAssetDirectories.push(newPath);
        writeConfig(cfg);
      }
      send({ type: 'externalAssetDirectoriesUpdated', dirs: cfg.externalAssetDirectories });
      void ctx.onReloadAssets?.(send);
      break;
    }

    case 'removeExternalAssetDirectory': {
      const removePath = msg.path as string | undefined;
      if (!removePath) break;
      const cfg = readConfig();
      cfg.externalAssetDirectories = cfg.externalAssetDirectories.filter((d) => d !== removePath);
      writeConfig(cfg);
      send({ type: 'externalAssetDirectoriesUpdated', dirs: cfg.externalAssetDirectories });
      void ctx.onReloadAssets?.(send);
      break;
    }

    case 'saveCardOrder': {
      const loaded = saveCardOrder(adapter, msg.order, (id) => store.has(id));
      // Every open office follows the reorder, the sender's included.
      if (loaded) store.broadcast(loaded);
      break;
    }

    case 'saveAreaMappings': {
      const rawMappings = msg.mappings;
      if (!rawMappings || typeof rawMappings !== 'object') {
        break;
      }
      const cfg = readConfig();
      cfg.standalone.areaMappings = rawMappings as Record<string, string[]>;
      writeConfig(cfg);
      break;
    }

    case 'setShowAreas': {
      const enabled = msg.enabled as boolean;
      adapter?.setSetting(KEY_SHOW_AREAS, enabled);
      break;
    }

    case 'setBypassPermissions': {
      if (typeof msg.enabled !== 'boolean' || !adapter) break;
      adapter.setSetting(KEY_BYPASS_PERMISSIONS, msg.enabled);
      // Every launch reads the persisted posture, so every office must show it:
      // a second tab still reading "off" would launch with the flag regardless.
      // Published as read back, so a failed write shows the truth, not the ask.
      store.broadcast({
        type: 'bypassPermissionsUpdated',
        enabled: adapter.getSetting(KEY_BYPASS_PERMISSIONS, false),
      });
      break;
    }

    case 'setShowHostDirectories': {
      if (typeof msg.enabled !== 'boolean' || !adapter) break;
      adapter.setSetting(KEY_SHOW_HOST_DIRECTORIES, msg.enabled);
      // The list is what changed, so every office gets it again -- the same
      // signal a Directory mutation sends.
      store.broadcast(directoriesMessage(ctx));
      break;
    }

    case 'saveDirectory':
    case 'removeDirectory':
    case 'requestDirectorySuggestions':
      // Shared with the VS Code adapter: same validation, same union, same
      // machine-wide config. Success rebroadcasts to every connected office
      // (store.broadcast fans out to all sockets); a rejection — and the
      // suggestion list — answers only the client that asked.
      handleDirectoryClientMessage(msg, {
        hostDirectories: () => shownHostDirectoriesFor(ctx),
        broadcast: (message) => store.broadcast(message),
        reply: send,
        suggestions: () =>
          collectDirectorySuggestions(claudeProvider, shownHostDirectoriesFor(ctx)),
      });
      break;

    default:
      // focusAgent is handled entirely client-side in standalone (it focuses the
      // drawer tab, which the server has no say in). exportLayout / importLayout
      // still require IDE-specific handling.
      break;
  }
}

/**
 * Run the install/uninstall side effect, then persist the provider's preference — only after it settled and only when
 * the on-disk result agrees. Writing it first strands the user when an uninstall fails: entries keep firing while the
 * persisted hooks-off makes the next startup skip the gate entirely. Shared by the Settings toggle and the consent
 * dialog's Install (both are grants). Never rejects — it is fire-and-forget and bound by the ConsentEffects contract,
 * so a failure surfaces on the console here or nowhere.
 */
async function applyHooksPreference(
  ctx: ClientMessageContext,
  send: WsSend,
  provider: HookProvider,
  enabled: boolean,
): Promise<void> {
  try {
    await ctx.onSetHooksEnabled?.(provider.id, enabled);
    const installed = await provider.areHooksInstalled();
    if (installed === enabled) {
      setHooksEnabled(provider.id, enabled);
      // The runtime's single hooksEnabled ref gates the CLAUDE scanners; it
      // follows only the Claude provider until the scanners grow per-provider
      // awareness alongside the Settings UI.
      if (ctx.runtime && provider.id === claudeProvider.id) {
        ctx.runtime.hooksEnabled.current = enabled;
      }
    }
    // Always report the ACTUAL install state — the toggle expresses intent,
    // not outcome (the installer refuses to touch an unparseable file).
    send({ type: 'hooksStatus', providerId: provider.id, installed });
  } catch (err) {
    console.error('[Pixel Agents] Applying the hooks preference failed:', err);
  }
}

/**
 * This surface's half of carrying out a consent answer for one provider. The choice→action rule and the write order
 * live in the shared consent modules; only these effects are standalone-specific (console, socket), each bound to the
 * one provider being answered.
 */
function standaloneConsentEffects(
  ctx: ClientMessageContext,
  send: WsSend,
  provider: HookProvider,
): ConsentEffects {
  return {
    setHooksEnabled: (enabled) => applyHooksPreference(ctx, send, provider, enabled),
    uninstallHooks: async () => {
      // The same side effect the toggle runs, minus the preference write. The
      // catch keeps the never-reject contract true by construction — the host
      // callback's own contract is unstated.
      try {
        await ctx.onSetHooksEnabled?.(provider.id, false);
      } catch (err) {
        console.error('[Pixel Agents] Hook uninstall failed:', err);
      }
    },
    areHooksInstalled: () => provider.areHooksInstalled(),
    syncHooksPreferenceOff: () => {
      // Durable writes are the executor's own atomic recordHooksDecline; this
      // only mirrors the live runtime ref the CLAUDE scanners read, so another
      // provider's answer can never flip Claude's fallback behavior.
      if (ctx.runtime && provider.id === claudeProvider.id) {
        ctx.runtime.hooksEnabled.current = false;
      }
    },
    reportHooksStatus: async () => {
      try {
        send({
          type: 'hooksStatus',
          providerId: provider.id,
          installed: await provider.areHooksInstalled(),
        });
      } catch {
        // Never let a status broadcast mask the error already surfaced.
      }
    },
  };
}

function handleWebviewReady(send: WsSend, ctx: ClientMessageContext): void {
  const { store, runtime, cache } = ctx;
  const adapter = store.getAdapter();

  // 0. Access, first: a read-only office hides every control that would send
  // a change (all refused by refuseReadOnly), so it must know before it draws
  // them.
  send({ type: 'officeAccess', readOnly: ctx.privileged !== true });

  // 1. Provider capabilities (must arrive before any agent messages)
  send({
    type: 'providerCapabilities',
    readingTools: [...claudeProvider.readingTools, ...codexProvider.readingTools],
    subagentToolNames: [...claudeProvider.subagentToolNames],
  });

  // 1b. Terminal availability. Gates the whole terminal UI (the + Agent button
  // and the drawer), so it must land before the client can act on agents.
  // Absent ptyManager = VS Code embedded mode, which owns its own terminals and
  // must not be told the standalone terminal is unavailable.
  // Availability is per CONNECTION, not per server: an untokened client is told
  // the terminal is unavailable (with the reason) because launchAgent and the
  // terminal socket would refuse it anyway -- better a disabled button that
  // says why than one that silently does nothing.
  if (ctx.ptyManager) {
    const privileged = ctx.privileged === true;
    send({
      type: 'terminalAvailability',
      available: privileged && ctx.ptyManager.isAvailable(),
      reason:
        ctx.ptyManager.unavailableReason() ??
        (privileged ? undefined : TERMINAL_REQUIRES_TOKEN_REASON),
    });
  }

  // 2. Character profiles (the cast agents are drawn from), then the assets
  //    (from server cache, loaded at startup via pngjs)
  send(characterProfilesLoadedMessage());
  send(recentCharactersMessage());
  if (cache) {
    send({ type: 'characterSpritesLoaded', characters: cache.characters.characters });
    if (cache.pets) {
      send({
        type: 'petSpritesLoaded',
        pets: cache.pets.pets,
        petNames: cache.pets.manifests.map((m) => m.name),
      });
    }
    if (cache.floorTiles) {
      send({ type: 'floorTilesLoaded', sprites: cache.floorTiles });
    }
    if (cache.wallTiles) {
      send({ type: 'wallTilesLoaded', sets: cache.wallTiles });
    }
    if (cache.carpetTiles) {
      send({ type: 'carpetTilesLoaded', sets: cache.carpetTiles });
    }
    if (cache.furniture) {
      send({
        type: 'furnitureAssetsLoaded',
        catalog: cache.furniture.catalog,
        sprites: Object.fromEntries(cache.furniture.sprites),
      });
    }
  }

  // 3. Layout is sent AFTER existingAgents — see step 7 below. The webview
  // buffers agents from existingAgents and only materializes them on the next
  // layoutLoaded (useExtensionMessages.ts: "Buffer agents — they'll be added
  // in layoutLoaded"), so layout-first would leave a client that connects
  // after agent creation with no characters.

  // 4. Settings (from adapter, with sensible defaults when adapter is absent)
  const cfg = readConfig();
  const settings = settingsSnapshot(adapter);
  const { watchAllSessions, hooksEnabled } = settings;
  send(settings);

  // 4a. Actual install state, distinct from the hooksEnabled preference —
  // hooksEnabled defaults true while first-run consent is still pending. The
  // provider checks are async, so these land as follow-ups right after the
  // synchronous handshake; the webview's default (not installed) is the safe
  // assumption until each arrives. One status + at most one ask PER PROVIDER.
  for (const provider of hookProviders) {
    // One provider's unreadable settings file must degrade to
    // installed=false (matching the executor's fail-closed read: no choice
    // ever uninstalls on a guess) rather than surface as an unhandled
    // rejection that can take the process down — and must never block the
    // other providers' statuses.
    void provider
      .areHooksInstalled()
      .catch((err: unknown) => {
        console.error(`[Pixel Agents] hooks status check failed for provider ${provider.id}:`, err);
        return false;
      })
      .then((installed) => {
        send({ type: 'hooksStatus', providerId: provider.id, installed });
        // 4a-bis. First-run consent, asked in the app: this connect is the moment the user can be asked, so the ask
        // rides the handshake and consentGate owns every condition (VS Code calls the same function). The record is
        // re-read here rather than taken from startup — another tab may have answered while this one loaded.
        // Dismissing sends nothing, so the ask returns on the next connect: fail-closed, never nagging in-session.
        const request = hooksConsentRequest(
          {
            installed,
            hooksEnabled: getHooksEnabled(provider.id),
            consentAnswered: getHooksConsent(provider.id) !== 'unanswered',
            privileged: ctx.privileged === true,
          },
          provider,
        );
        if (request) send({ ...request }); // spread: WsSend takes an index-signature shape
      });
  }

  // 4a-ter. Usage bars: the operator's account usage, privileged clients only.
  if (ctx.privileged) {
    for (const message of usageSnapshotMessages()) send({ ...message });
    send({ ...claudeAccountsMessage() }); // fork: the Claude accounts
  }

  // 4b. Directory→Area mappings (must arrive before existingAgents so the
  // webview seat-preference logic has the dict when characters are created).
  send({
    type: 'areaMappingsLoaded',
    mappings: cfg.standalone.areaMappings ?? {},
  });

  // 4c. Directories: the user-defined ones from the shared config merged with
  // standalone's native context, the directory the server was started from —
  // one read-only host entry, the counterpart of VS Code contributing its
  // workspace folders. Gated on ptyManager for the same reason
  // terminalAvailability is: no ptyManager means VS Code embedded mode, whose
  // adapter contributes its own Directories.
  if (ctx.ptyManager) {
    send(directoriesMessage(ctx));
  }

  // Sync runtime refs with the persisted settings so scanners behave correctly
  // from the first tick after a server restart.
  if (runtime) {
    runtime.watchAllSessions.current = watchAllSessions;
    runtime.hooksEnabled.current = hooksEnabled;
  }

  // 5. Restore persisted external agents (standalone only; VS Code handles its own restore)
  runtime?.restoreExternalAgents();

  // 6. Existing agents (either just restored, or from VS Code adapter if present)
  const agentIds: number[] = [];
  const directoryNames: Record<number, string> = {};
  const externalAgents: Record<number, boolean> = {};
  const persistedSeats = adapter?.loadSeats() ?? {};
  const agentMeta: Record<
    number,
    {
      palette?: number;
      repeat?: number;
      seatId?: string;
      providerId?: string;
      sessionIds?: string[];
    }
  > = {};
  for (const [id, agent] of store) {
    agentIds.push(id);
    if (agent.directoryName) {
      directoryNames[id] = agent.directoryName;
    }
    if (agent.isExternal) {
      externalAgents[id] = true;
    }
    const persisted = persistedSeats[String(id)];
    agentMeta[id] = {
      palette: agent.palette,
      repeat: agent.repeat,
      seatId: persisted?.seatId,
      providerId: agent.providerId,
      sessionIds: sessionsOf(agent),
    };
  }
  // Before the agents, so their cards appear in order rather than reshuffle.
  send(cardOrderMessage(adapter));
  send({
    type: 'existingAgents',
    agents: agentIds,
    agentMeta,
    directoryNames,
    externalAgents,
  });

  // 7. Layout last (see step 3): flushes the webview's buffered existingAgents
  // into characters once seats are rebuilt.
  const savedLayout = readLayoutFromFile();
  send({ type: 'layoutLoaded', layout: savedLayout ?? cache?.defaultLayout ?? null });

  // 8. Agent state, AFTER layoutLoaded -- the characters they target only
  // exist once the layout flush creates them. Without this a reconnecting
  // client shows bare characters until each agent takes another turn.
  resendAgentActivity(send, store);
  for (const roleMsg of agentRoleMessages(store)) send(roleMsg);
  for (const nickMsg of agentNicknameMessages(store, getHookProvider())) send(nickMsg);
  send(orgMessage());

  // 9. Re-announce live terminals AFTER existingAgents, so a browser that
  // reloaded (or a second tab) rebuilds its drawer tabs. The PTY outlives the
  // socket, so these sessions are still attachable and their scrollback replays
  // on connect. Privileged connections only: an untokened client was told the
  // terminal is unavailable and could not attach anyway.
  if (ctx.ptyManager && ctx.privileged) {
    for (const id of agentIds) {
      if (ctx.ptyManager.has(id)) {
        send({ type: 'terminalSessionOpened', agentId: id });
      }
    }
  }
}

/**
 * The settingsLoaded snapshot: sent on connect, and re-sent to a read-only
 * client whose setting change was refused (refuseReadOnly), so its optimistic
 * toggle snaps back to the truth.
 */
function settingsSnapshot(adapter: StateAdapter | undefined) {
  return {
    type: 'settingsLoaded',
    soundEnabled: adapter?.getSetting(KEY_SOUND_ENABLED, true) ?? true,
    lastSeenVersion: adapter?.getSetting(KEY_LAST_SEEN_VERSION, '') ?? '',
    extensionVersion: process.env.PIXEL_AGENTS_VERSION ?? '',
    watchAllSessions: adapter?.getSetting(KEY_WATCH_ALL_SESSIONS, false) ?? false,
    alwaysShowLabels: adapter?.getSetting(KEY_ALWAYS_SHOW_LABELS, false) ?? false,
    ghostHeadlessAgents: adapter?.getSetting(KEY_GHOST_HEADLESS_AGENTS, false) ?? false,
    // A single boolean carrying the CLAUDE provider's preference until the
    // Settings UI grows a per-provider list -- its sole webview reader is the
    // hooks tooltip gate.
    hooksEnabled: getHooksEnabled(claudeProvider.id),
    hooksInfoShown: adapter?.getSetting(KEY_HOOKS_INFO_SHOWN, false) ?? false,
    externalAssetDirectories: readConfig().externalAssetDirectories,
    showAreas: adapter?.getSetting(KEY_SHOW_AREAS, false) ?? false,
    bypassPermissions: adapter?.getSetting(KEY_BYPASS_PERMISSIONS, false) ?? false,
    showHostDirectories: adapter?.getSetting(KEY_SHOW_HOST_DIRECTORIES, false) ?? false,
  } as const;
}

/** Message types already reported as refused, so a read-only client that keeps
 *  sending (seat saves, layout saves) logs once per type, not per message. */
const reportedRefusals = new Set<string>();

/**
 * Drop a message from a read-only (unprivileged) client. Where the UI changes
 * optimistically before the server answers, the refused client is re-sent the
 * real state so the control snaps back instead of showing a change that was
 * never made -- the same "answer with the truth" rule as a failed hooks install.
 */
function refuseReadOnly(
  msg: Record<string, unknown>,
  send: WsSend,
  ctx: ClientMessageContext,
): void {
  const type = String(msg.type);
  if (!reportedRefusals.has(type)) {
    reportedRefusals.add(type);
    console.warn(
      `[Pixel Agents] Ignoring ${type} from a read-only client. Changes need the tokened URL the CLI printed (at localhost or an --allowed-host name).`,
    );
  }
  switch (msg.type) {
    case 'setHooksEnabled': {
      const provider = hookProviderById(msg.providerId);
      if (!provider) return;
      void provider
        .areHooksInstalled()
        .then((installed) => send({ type: 'hooksStatus', providerId: provider.id, installed }));
      return;
    }
    case 'setSoundEnabled':
    case 'setAlwaysShowLabels':
    case 'setGhostHeadlessAgents':
    case 'setWatchAllSessions':
    case 'setShowAreas':
    case 'setBypassPermissions':
    case 'setShowHostDirectories':
      send(settingsSnapshot(ctx.store.getAdapter()));
      return;
    case 'addExternalAssetDirectory':
    case 'removeExternalAssetDirectory':
      send({
        type: 'externalAssetDirectoriesUpdated',
        dirs: readConfig().externalAssetDirectories,
      });
      return;
    case 'saveCardOrder':
      // The bar showed the reorder already: put it back.
      send(cardOrderMessage(ctx.store.getAdapter()));
      return;
    case 'saveAreaMappings':
      send({ type: 'areaMappingsLoaded', mappings: readConfig().standalone.areaMappings ?? {} });
      return;
    case 'saveCharacterProfiles':
      // Answered like any refused save, so the editor drops the edit instead of keeping it.
      send(refusedSaveAnswer(msg));
      return;
  }
}
