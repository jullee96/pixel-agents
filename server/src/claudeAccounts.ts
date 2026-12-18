/**
 * Claude accounts (fork feature, the way Orca does it): each account past the default is a
 * CLAUDE_CONFIG_DIR of its own, ~/.pixel-agents/claude-accounts/<id>/, logged in on its
 * own. It shares ~/.claude's conversations, settings (the office's hooks), skills and
 * CLAUDE.md through symlinks, so an agent can move between accounts and resume the same
 * conversation. 'default' is ~/.claude itself. The account picked in the office (its
 * usage card) is the one new Claude agents start on; the list and the pick are kept in
 * ~/.pixel-agents/claude-accounts.json.
 */

import { type ChildProcess, spawn } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

import type { ClaudeAccounts, ClaudeLogin } from '../../core/src/messages.js';
import { PIXEL_AGENTS_DIR } from './constants.js';
import { writeJsonAtomic } from './jsonFileWatcher.js';
import { isRecord } from './serverConfig.js';

export const DEFAULT_ACCOUNT = 'default';
const DEFAULT_NAME = '기본';

/** What every account shares with ~/.claude. Not the login (.credentials.json), nor the
 *  org's managed settings (policy-limits*, remote-settings*), nor .claude.json's backups. */
const SHARED = [
  'projects',
  'settings.json',
  'CLAUDE.md',
  'plugins',
  'skills',
  'agents',
  'commands',
  'output-styles',
  'keybindings.json',
  'teams',
  'tasks',
  'todos',
  'file-history',
  'history.jsonl',
];
/** Copied from ~/.claude.json into a new account's own: its MCP servers and the folders
 *  it trusts, and that its first start is past (it logs in with `claude auth login`,
 *  startLogin, so an agent on it never stops at the first-run screens). */
const COPIED_CONFIG = [
  'mcpServers',
  'projects',
  'theme',
  'hasCompletedOnboarding',
  'lastOnboardingVersion',
];

interface Account {
  id: string;
  name: string;
}
interface Saved {
  current: string;
  accounts: Account[];
  /** The default account's name, once renamed. */
  defaultName?: string;
}

/** Functions, not constants: tests mock os.homedir after this module loads. */
const claudeDir = () => path.join(os.homedir(), '.claude');
const pixelDir = () => path.join(os.homedir(), PIXEL_AGENTS_DIR);
const savedFile = () => path.join(pixelDir(), 'claude-accounts.json');
export const accountDir = (id: string) => path.join(pixelDir(), 'claude-accounts', id);
const configDir = (id: string) => (id === DEFAULT_ACCOUNT ? claudeDir() : accountDir(id));

function read(): Saved {
  try {
    const raw: unknown = JSON.parse(fs.readFileSync(savedFile(), 'utf-8'));
    if (!isRecord(raw)) throw new Error('not an object');
    const accounts = (Array.isArray(raw.accounts) ? raw.accounts : []).filter(
      (a): a is Account =>
        isRecord(a) &&
        typeof a.id === 'string' &&
        /^[a-z0-9]+$/.test(a.id) &&
        typeof a.name === 'string',
    );
    const current = typeof raw.current === 'string' ? raw.current : DEFAULT_ACCOUNT;
    return {
      current: accounts.some((a) => a.id === current) ? current : DEFAULT_ACCOUNT,
      accounts,
      ...(typeof raw.defaultName === 'string' && raw.defaultName
        ? { defaultName: raw.defaultName }
        : {}),
    };
  } catch {
    return { current: DEFAULT_ACCOUNT, accounts: [] };
  }
}

export function listAccounts(): Account[] {
  const saved = read();
  return [{ id: DEFAULT_ACCOUNT, name: saved.defaultName ?? DEFAULT_NAME }, ...saved.accounts];
}

/** The account new Claude agents start on: the one picked, while it is logged in. */
export function currentAccount(): string {
  const { current } = read();
  return isLoggedIn(current) ? current : DEFAULT_ACCOUNT;
}

/** Start new Claude agents on this account; false for one unknown or not logged in. */
export function setCurrentAccount(id: string): boolean {
  const saved = read();
  if (id !== DEFAULT_ACCOUNT && !saved.accounts.some((a) => a.id === id)) return false;
  if (!isLoggedIn(id)) return false;
  writeJsonAtomic(savedFile(), { ...saved, current: id });
  return true;
}

/** Give an account (the default too) another name; false for an empty name or unknown id. */
export function renameAccount(id: string, name: string): boolean {
  const trimmed = name.trim().slice(0, 20);
  const saved = read();
  if (!trimmed) return false;
  if (id === DEFAULT_ACCOUNT) {
    writeJsonAtomic(savedFile(), { ...saved, defaultName: trimmed });
    return true;
  }
  if (!saved.accounts.some((a) => a.id === id)) return false;
  const accounts = saved.accounts.map((a) => (a.id === id ? { ...a, name: trimmed } : a));
  writeJsonAtomic(savedFile(), { ...saved, accounts });
  return true;
}

/** A new account (its folder ready to log in); null for an empty name. */
export function addAccount(name: string): Account | null {
  const trimmed = name.trim().slice(0, 20);
  if (!trimmed) return null;
  const saved = read();
  const account = { id: `a${Date.now().toString(36)}`, name: trimmed };
  writeJsonAtomic(savedFile(), { ...saved, accounts: [...saved.accounts, account] });
  prepareAccountDir(account.id);
  return account;
}

/** Link what the account shares with ~/.claude (anything new there since, too), and give
 *  it its own .claude.json once. */
// ponytail: a CLI that rewrites settings.json by rename turns its link into a copy, and
// MCP servers added to ~/.claude.json later don't reach an account; sync both if that bites.
export function prepareAccountDir(id: string): void {
  const dir = accountDir(id);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  fs.mkdirSync(path.join(claudeDir(), 'projects'), { recursive: true });
  for (const name of SHARED) {
    const target = path.join(claudeDir(), name);
    const link = path.join(dir, name);
    if (!fs.existsSync(target)) continue;
    try {
      fs.lstatSync(link);
    } catch {
      fs.symlinkSync(target, link);
    }
  }
  const own = path.join(dir, '.claude.json');
  if (fs.existsSync(own)) return;
  let base: Record<string, unknown> = {};
  try {
    const raw: unknown = JSON.parse(
      fs.readFileSync(path.join(os.homedir(), '.claude.json'), 'utf-8'),
    );
    if (isRecord(raw)) base = raw;
  } catch {
    // none yet: the account starts bare
  }
  const copied = Object.fromEntries(
    COPIED_CONFIG.filter((k) => k in base).map((k) => [k, base[k]]),
  );
  fs.writeFileSync(own, JSON.stringify(copied, null, 2), { mode: 0o600 });
}

/** The environment a Claude session on this account runs with: always an explicit
 *  CLAUDE_CONFIG_DIR, even for the default (~/.claude). Explicit so a stray
 *  CLAUDE_CONFIG_DIR in the server's own environment can't make the default account (or a
 *  usage poll on it) read whatever that stray dir points at. */
export function accountEnv(id: string): Record<string, string> {
  const resolved = read().accounts.some((a) => a.id === id) ? id : DEFAULT_ACCOUNT;
  if (resolved !== DEFAULT_ACCOUNT) prepareAccountDir(resolved);
  return { CLAUDE_CONFIG_DIR: configDir(resolved) };
}

/** An account's name as the office shows it (its id when unknown). */
export function accountName(id: string): string {
  return listAccounts().find((a) => a.id === id)?.name ?? id;
}

/** Who an account is logged in as: its .claude.json's oauthAccount (the default's is
 *  ~/.claude.json), {} when nobody. */
function oauthAccountOf(id: string): Record<string, unknown> {
  const file =
    id === DEFAULT_ACCOUNT
      ? path.join(os.homedir(), '.claude.json')
      : path.join(configDir(id), '.claude.json');
  try {
    const raw: unknown = JSON.parse(fs.readFileSync(file, 'utf-8'));
    return isRecord(raw) && isRecord(raw.oauthAccount) ? raw.oauthAccount : {};
  } catch {
    return {}; // not logged in yet
  }
}

/** How much of a transcript's tail (then head) is searched for its owner. */
const OWNER_SCAN_BYTES = 4 * 1024 * 1024;

/** The accountUuid of a transcript's newest `session-owner` record, searched in its tail
 *  (Claude Code writes one on every resume), then its head. */
function sessionOwner(transcript: string): string | undefined {
  let fd: number | undefined;
  try {
    fd = fs.openSync(transcript, 'r');
    const size = fs.fstatSync(fd).size;
    const len = Math.min(size, OWNER_SCAN_BYTES);
    for (const start of size > len ? [size - len, 0] : [0]) {
      const buf = Buffer.alloc(len);
      fs.readSync(fd, buf, 0, len, start);
      const lines = buf.toString('utf-8').split('\n');
      for (let i = lines.length - 1; i >= 0; i--) {
        if (!lines[i].startsWith('{"type":"session-owner"')) continue;
        try {
          const record: unknown = JSON.parse(lines[i]);
          if (isRecord(record) && typeof record.accountUuid === 'string') return record.accountUuid;
        } catch {
          // a line cut by the read window
        }
      }
    }
  } catch {
    // unreadable: owner unknown
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
  return undefined;
}

/**
 * Fork: the account a Claude session belongs to. Claude Code binds a session to the login
 * that started it and won't resume it under another ("This session belongs to another
 * account", whose only choice exits), so a resume has to run on this account. Undefined
 * when the transcript names no owner or no account here is logged in as it.
 */
export function accountOfSession(transcript: string): string | undefined {
  const owner = sessionOwner(transcript);
  if (!owner) return undefined;
  return listAccounts().find((a) => oauthAccountOf(a.id).accountUuid === owner)?.id;
}

/** Which account a CLAUDE_CONFIG_DIR belongs to (unset or unknown: the default). */
export function accountOfConfigDir(dir: unknown): string {
  if (typeof dir !== 'string' || !dir) return DEFAULT_ACCOUNT;
  const hit = read().accounts.find((a) => path.resolve(accountDir(a.id)) === path.resolve(dir));
  return hit?.id ?? DEFAULT_ACCOUNT;
}

/** The account a running process was started on, read from its environment (Linux);
 *  undefined when it can't be read. */
export function accountOfPid(pid: number | null | undefined): string | undefined {
  if (!pid) return undefined;
  try {
    const env = fs.readFileSync(`/proc/${pid}/environ`, 'utf-8').split('\0');
    const dir = env.find((e) => e.startsWith('CLAUDE_CONFIG_DIR='))?.slice(18);
    return accountOfConfigDir(dir);
  } catch {
    return undefined;
  }
}

/** Where the account's usage is kept and sent: the default's under the provider's id. */
export function usageKey(id: string): string {
  return id === DEFAULT_ACCOUNT ? 'claude' : `claude:${id}`;
}

/** Whether the account holds a Claude login: its credentials file has a claude.ai entry
 *  (only the key is looked at; the file can also hold MCP servers' tokens alone). */
export function isLoggedIn(id: string): boolean {
  try {
    const raw: unknown = JSON.parse(
      fs.readFileSync(path.join(configDir(id), '.credentials.json'), 'utf-8'),
    );
    return isRecord(raw) && isRecord(raw.claudeAiOauth);
  } catch {
    return false;
  }
}

const LOGIN_TIMEOUT_MS = 10 * 60_000;
const logins = new Map<string, { child: ChildProcess; url?: string }>();

/**
 * Log an account in: `claude auth login` on its config dir, with no browser of its own
 * (the office shows the page to open, and takes the code that page gives back). `emit`
 * hears it waiting (with the page), then done or failed. A login already under way is
 * told again, not started twice.
 */
export function startLogin(id: string, emit: (message: ClaudeLogin) => void): void {
  if (id !== DEFAULT_ACCOUNT && !read().accounts.some((a) => a.id === id)) return;
  const running = logins.get(id);
  if (running) {
    if (running.url)
      emit({ type: 'claudeLogin', accountId: id, state: 'waiting', url: running.url });
    return;
  }
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    ...accountEnv(id),
    BROWSER: '/bin/true',
    PATH: `${path.join(os.homedir(), '.local', 'bin')}${path.delimiter}${process.env.PATH ?? ''}`,
  };
  delete env.DISPLAY;
  delete env.WAYLAND_DISPLAY;
  const child = spawn('claude', ['auth', 'login'], { env, stdio: ['pipe', 'pipe', 'pipe'] });
  const entry: { child: ChildProcess; url?: string } = { child };
  logins.set(id, entry);
  const timer = setTimeout(() => child.kill(), LOGIN_TIMEOUT_MS);
  const onOutput = (chunk: Buffer) => {
    const url = /https:\/\/\S+/.exec(chunk.toString('utf-8'))?.[0];
    if (url && !entry.url) {
      entry.url = url;
      emit({ type: 'claudeLogin', accountId: id, state: 'waiting', url });
    }
  };
  child.stdout?.on('data', onOutput);
  child.stderr?.on('data', onOutput);
  const end = () => {
    if (logins.get(id) !== entry) return;
    clearTimeout(timer);
    logins.delete(id);
    emit({ type: 'claudeLogin', accountId: id, state: isLoggedIn(id) ? 'done' : 'failed' });
  };
  child.on('exit', end);
  child.on('error', end);
  child.stdin?.on('error', () => child.kill()); // a code sent after it quit: no crash
}

/** The code the login page gave back, for the account's login under way (never logged). */
export function submitLoginCode(id: string, code: string): void {
  const stdin = logins.get(id)?.child.stdin;
  if (stdin && code.trim()) stdin.write(`${code.trim()}\n`);
}

/** The accounts as the office shows them: logged in or not (isLoggedIn), and who (its .claude.json's account e-mail and organization). */
export function claudeAccountsMessage(): ClaudeAccounts {
  return {
    type: 'claudeAccounts',
    current: currentAccount(),
    accounts: listAccounts().map((a) => {
      const who = oauthAccountOf(a.id);
      return {
        id: a.id,
        name: a.name,
        usageKey: usageKey(a.id),
        loggedIn: isLoggedIn(a.id),
        ...(typeof who.emailAddress === 'string' ? { email: who.emailAddress } : {}),
        ...(typeof who.organizationName === 'string' ? { org: who.organizationName } : {}),
      };
    }),
  };
}
