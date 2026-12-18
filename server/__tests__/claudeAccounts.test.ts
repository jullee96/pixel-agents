import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

import { beforeAll, describe, expect, it } from 'vitest';

import {
  accountDir,
  accountEnv,
  accountOfConfigDir,
  accountOfSession,
  addAccount,
  claudeAccountsMessage,
  currentAccount,
  renameAccount,
  setCurrentAccount,
  startLogin,
  submitLoginCode,
  usageKey,
} from '../src/claudeAccounts.js';

describe('Claude accounts', () => {
  let home = '';
  beforeAll(() => {
    home = fs.mkdtempSync(path.join(os.tmpdir(), 'pixel-accounts-'));
    process.env.HOME = home;
    const claude = path.join(home, '.claude');
    fs.mkdirSync(path.join(claude, 'skills'), { recursive: true });
    fs.writeFileSync(path.join(claude, 'settings.json'), '{}');
    fs.writeFileSync(
      path.join(claude, '.credentials.json'),
      JSON.stringify({ claudeAiOauth: { accessToken: 'x' } }),
    );
    fs.writeFileSync(path.join(claude, 'policy-limits.json'), '{}');
    fs.writeFileSync(
      path.join(home, '.claude.json'),
      JSON.stringify({
        oauthAccount: { emailAddress: 'work@example.com', organizationName: 'Work' },
        mcpServers: { a: {} },
        hasCompletedOnboarding: true,
      }),
    );
  });

  it('shares ~/.claude but not its login, policies or account', () => {
    const account = addAccount(' 개인 ');
    expect(account?.name).toBe('개인');
    const dir = accountDir(account!.id);
    expect(fs.readlinkSync(path.join(dir, 'settings.json'))).toBe(
      path.join(home, '.claude', 'settings.json'),
    );
    expect(fs.readlinkSync(path.join(dir, 'projects'))).toBe(
      path.join(home, '.claude', 'projects'),
    );
    expect(fs.existsSync(path.join(dir, 'skills'))).toBe(true);
    expect(fs.existsSync(path.join(dir, '.credentials.json'))).toBe(false);
    expect(fs.existsSync(path.join(dir, 'policy-limits.json'))).toBe(false);
    expect(JSON.parse(fs.readFileSync(path.join(dir, '.claude.json'), 'utf-8'))).toEqual({
      mcpServers: { a: {} },
      hasCompletedOnboarding: true,
    });
  });

  it('runs an account on its own config dir and knows it back', () => {
    const id = claudeAccountsMessage().accounts[1].id;
    // Fork: explicit even for the default, so a stray CLAUDE_CONFIG_DIR can't redirect it.
    expect(accountEnv('default')).toEqual({ CLAUDE_CONFIG_DIR: path.join(home, '.claude') });
    expect(accountEnv(id)).toEqual({ CLAUDE_CONFIG_DIR: accountDir(id) });
    expect(accountOfConfigDir(accountDir(id))).toBe(id);
    expect(accountOfConfigDir(undefined)).toBe('default');
    expect(usageKey(id)).toBe(`claude:${id}`);
    expect(usageKey('default')).toBe('claude');
  });

  it('picks an account, and tells who is logged in where', () => {
    const msg = claudeAccountsMessage();
    const [work, own] = msg.accounts;
    expect(work).toMatchObject({ id: 'default', loggedIn: true, email: 'work@example.com' });
    expect(own).toMatchObject({ name: '개인', loggedIn: false });
    // MCP servers' tokens alone are no Claude login.
    fs.writeFileSync(
      path.join(accountDir(own.id), '.credentials.json'),
      JSON.stringify({ mcpOAuth: { s: {} } }),
    );
    expect(claudeAccountsMessage().accounts[1].loggedIn).toBe(false);
    expect(own.email).toBeUndefined();
    expect(setCurrentAccount('nope')).toBe(false);
    // Not logged in: new agents can't start on it.
    expect(setCurrentAccount(own.id)).toBe(false);
    expect(currentAccount()).toBe('default');
    expect(renameAccount('default', ' 비즈니스 ')).toBe(true);
    expect(renameAccount(own.id, '')).toBe(false);
    expect(claudeAccountsMessage().accounts.map((a) => a.name)).toEqual(['비즈니스', '개인']);
  });

  it('logs in from the page and the code it gives back', async () => {
    // A stand-in `claude auth login`: shows the page, takes a code, writes a login.
    const bin = path.join(home, '.local', 'bin');
    fs.mkdirSync(bin, { recursive: true });
    fs.writeFileSync(
      path.join(bin, 'claude'),
      '#!/bin/sh\necho "visit: https://example.com/login?x=1"\nread code\n' +
        '[ "$code" = "ok-code" ] && echo \'{"claudeAiOauth":{}}\' > "$CLAUDE_CONFIG_DIR/.credentials.json"\n',
      { mode: 0o755 },
    );
    const id = claudeAccountsMessage().accounts[1].id;
    const seen: string[] = [];
    const done = new Promise<void>((resolve) =>
      startLogin(id, (m) => {
        seen.push(`${m.state}${m.url ? ` ${m.url}` : ''}`);
        if (m.state === 'waiting') submitLoginCode(id, ' ok-code ');
        else resolve();
      }),
    );
    await done;
    expect(seen).toEqual(['waiting https://example.com/login?x=1', 'done']);
    expect(claudeAccountsMessage().accounts[1].loggedIn).toBe(true);
    expect(setCurrentAccount(id)).toBe(true);
    expect(currentAccount()).toBe(id);
  });
  it("knows which account a session belongs to, from its transcript's newest owner", () => {
    const own = claudeAccountsMessage().accounts[1].id;
    const work = JSON.parse(fs.readFileSync(path.join(home, '.claude.json'), 'utf-8'));
    fs.writeFileSync(
      path.join(home, '.claude.json'),
      JSON.stringify({ ...work, oauthAccount: { ...work.oauthAccount, accountUuid: 'u-work' } }),
    );
    fs.writeFileSync(
      path.join(accountDir(own), '.claude.json'),
      JSON.stringify({ oauthAccount: { accountUuid: 'u-own' } }),
    );
    const owner = (uuid: string) =>
      JSON.stringify({ type: 'session-owner', accountUuid: uuid, via: 'login', sessionId: 's' });
    const transcript = (lines: string[]) => {
      const file = path.join(home, `t-${Math.random()}.jsonl`);
      fs.writeFileSync(file, lines.join('\n') + '\n');
      return file;
    };
    // a message that only quotes such a record is no owner
    const quoted = JSON.stringify({ type: 'user', message: { content: owner('u-own') } });
    expect(accountOfSession(transcript([owner('u-work'), quoted]))).toBe('default');
    expect(accountOfSession(transcript([owner('u-work'), owner('u-own')]))).toBe(own);
    expect(accountOfSession(transcript([owner('u-stranger')]))).toBeUndefined();
    expect(accountOfSession(transcript([quoted]))).toBeUndefined();
    expect(accountOfSession(path.join(home, 'missing.jsonl'))).toBeUndefined();
  });
});
