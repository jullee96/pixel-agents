import { useEffect, useState, useSyncExternalStore } from 'react';

import type {
  ClaudeAccount,
  ClaudeLogin,
  UsageLimits,
  UsageWindow,
} from '../../../core/src/messages.js';
import { Button } from '../components/ui/Button.js';
import { USAGE_BAR_TICK_MS, USAGE_BARS_LEFT_PX } from '../constants.js';
import { translateKo } from '../i18n/ko.js';
import { isKoreanMode } from '../i18n/koreanMode.js';
import { transport } from '../transport/index.js';
import { accountState, freshnessLabel, type UsageBarView, usageBarView } from './usageBarView.js';
import { claudeAccounts, claudeLogins, subscribeUsage, usageEntry } from './usageStore.js';

interface UsageBarsProps {
  /** The last usageLimits for the provider; undefined until the server sends it. */
  limits: UsageLimits | undefined;
  /** Whose plan it is, for people (usageBridgeStatus.providerName). */
  providerName: string;
  /** Phone: below the safe area, beside the menu button. */
  mobile: boolean;
}

/** The current time, re-read every `intervalMs`. */
function useNow(intervalMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

const FOLDED_KEY = 'pixel-agents.usageFolded';
function readFolded(): boolean {
  try {
    return localStorage.getItem(FOLDED_KEY) === '1';
  } catch {
    return false;
  }
}
function writeFolded(folded: boolean): void {
  try {
    localStorage.setItem(FOLDED_KEY, folded ? '1' : '0');
  } catch {
    // private window: it just won't be remembered
  }
}

/** Fork: the fold is shared by the card and its corner button (desktop: folded, the
 *  card gives way to UsageMiniButton under the record button). */
let foldedNow = readFolded();
const foldListeners = new Set<() => void>();
function setFolded(folded: boolean): void {
  foldedNow = folded;
  writeFolded(folded);
  foldListeners.forEach((l) => l());
}
function useFolded(): boolean {
  return useSyncExternalStore(
    (l) => {
      foldListeners.add(l);
      return () => foldListeners.delete(l);
    },
    () => foldedNow,
  );
}

/** The limits the card shows: the picked Claude account's when accounts are known. */
function useShownLimits(providerLimits: UsageLimits | undefined) {
  const accounts = useSyncExternalStore(subscribeUsage, claudeAccounts);
  const account = accounts?.accounts.find((a) => a.id === accounts.current);
  const accountLimits = useSyncExternalStore(subscribeUsage, () =>
    usageEntry(account?.usageKey ?? ''),
  ).limits;
  return { accounts, account, limits: account ? accountLimits : providerLimits };
}

/** "$314 / $500" for the spend cap, when Claude Code reports the dollars. */
function dollars(w: UsageWindow | undefined): string | null {
  if (w?.usedUsd === undefined || w.limitUsd === undefined) return null;
  return `$${Math.round(w.usedUsd)} / $${Math.round(w.limitUsd)}`;
}

/** How full a window is, for its colour: calm, getting there, nearly out. */
function levelOf(usedShare: number | null): 'ok' | 'warn' | 'low' | 'unknown' {
  if (usedShare === null) return 'unknown';
  if (usedShare >= 0.9) return 'low';
  if (usedShare >= 0.7) return 'warn';
  return 'ok';
}

/** One window: its name and share used on a line, a thin bar, then when it resets.
 *  Plain text (fork change), so 한국어 mode can translate it. */
function UsageRow({
  name,
  view,
  extra,
}: {
  name: string;
  view: UsageBarView;
  extra?: string | null;
}) {
  const used = view.remaining === null ? null : 1 - view.remaining;
  return (
    <div className="usage-row">
      <div className="usage-row-top">
        <span className="usage-name">{name}</span>
        {extra && (
          <span className="usage-extra" data-no-translate>
            {extra}
          </span>
        )}
        <span className="usage-pct">{used === null ? '--' : `${Math.round(used * 100)}%`}</span>
      </div>
      <div className="usage-track">
        <div
          className={`usage-fill usage-${levelOf(used)}`}
          style={{ width: `${(used ?? 0) * 100}%` }}
        />
      </div>
      <span className="usage-reset">{view.reset}</span>
    </div>
  );
}

/** Fork: one Claude account's chip: its name and state (5-hour share used, out until a
 *  reset, usable again); a click starts new agents on it. */
const RENAME_HINT =
  'Click: run every agent on this account (one that began on another goes on in a new session, with a handoff) · Right-click: rename';

function AccountChip({
  account,
  on,
  now,
  onRename,
}: {
  account: ClaudeAccount;
  on: boolean;
  now: number;
  onRename: () => void;
}) {
  const limits = useSyncExternalStore(subscribeUsage, () => usageEntry(account.usageKey)).limits;
  const state = accountState(limits, now);
  const who = [account.email, account.org].filter(Boolean).join(' · ');
  const hint = (isKoreanMode() && translateKo(RENAME_HINT)) || RENAME_HINT;
  return (
    <button
      type="button"
      className={`usage-acct ${on ? 'usage-acct-on' : ''} usage-acct-${account.loggedIn ? state.kind : 'out'}`}
      title={who ? `${who}\n${hint}` : hint}
      onContextMenu={(e) => {
        e.preventDefault();
        onRename();
      }}
      onClick={() =>
        account.loggedIn
          ? transport.send({ type: 'setClaudeAccount', accountId: account.id })
          : transport.send({ type: 'loginClaudeAccount', accountId: account.id })
      }
    >
      <span data-no-translate>{account.name}</span>
      {!account.loggedIn ? (
        <span>Log in needed</span>
      ) : state.kind === 'out' ? (
        <>
          <span>Limit reached</span>
          <span>{state.reset}</span>
        </>
      ) : state.kind === 'back' ? (
        <span>Available again</span>
      ) : state.kind === 'used' ? (
        <span data-no-translate>{state.percent}</span>
      ) : null}
    </button>
  );
}

/** Fork: an account's login under way: the page to open and log in on, and the code that
 *  page gives back; or that it didn't finish. */
function LoginBox({ account, login }: { account: ClaudeAccount; login: ClaudeLogin }) {
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  if (login.state === 'done') return null;
  if (login.state === 'failed') {
    return (
      <p className="usage-login usage-login-failed">
        <span data-no-translate>{account.name}</span>{' '}
        <span>Login didn't finish: click its chip to try again</span>
      </p>
    );
  }
  const submit = () => {
    if (!code.trim()) return;
    transport.send({ type: 'submitClaudeLoginCode', accountId: account.id, code: code.trim() });
    setCode('');
    setSent(true);
  };
  return (
    <div className="usage-login">
      <span data-no-translate>{account.name}</span>
      <a href={login.url} target="_blank" rel="noreferrer">
        1. Open the login page
      </a>
      {sent ? (
        <span>Checking…</span>
      ) : (
        <input
          className="usage-acct-name"
          value={code}
          autoComplete="off"
          placeholder="2. Paste the code here"
          onChange={(e) => setCode(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) submit();
          }}
        />
      )}
    </div>
  );
}

/** Fork: the Claude accounts in a row, and one more to add (it logs in from here). */
function AccountChips({ current, now }: { current: string; now: number }) {
  const accounts = useSyncExternalStore(subscribeUsage, claudeAccounts);
  const logins = useSyncExternalStore(subscribeUsage, claudeLogins);
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  const rename = (accountId: string, value: string) => {
    if (value.trim())
      transport.send({ type: 'renameClaudeAccount', accountId, name: value.trim() });
    setRenaming(null);
  };
  const [name, setName] = useState('');
  if (!accounts) return null;
  const add = () => {
    if (name.trim()) transport.send({ type: 'addClaudeAccount', name: name.trim() });
    setAdding(false);
    setName('');
  };
  return (
    <>
      <div className="usage-accts">
        {accounts.accounts.map((a) =>
          renaming === a.id ? (
            <input
              key={a.id}
              autoFocus
              className="usage-acct-name"
              defaultValue={a.name}
              aria-label="Account name"
              onBlur={(e) => rename(a.id, e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur();
                if (e.key === 'Escape') setRenaming(null);
              }}
            />
          ) : (
            <AccountChip
              key={a.id}
              account={a}
              on={a.id === current}
              now={now}
              onRename={() => setRenaming(a.id)}
            />
          ),
        )}
        {adding ? (
          <input
            autoFocus
            className="usage-acct-name"
            value={name}
            placeholder="Account name"
            onChange={(e) => setName(e.target.value)}
            onBlur={add}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) add();
              if (e.key === 'Escape') setAdding(false);
            }}
          />
        ) : (
          <button
            type="button"
            className="usage-acct usage-acct-add"
            title="Add a Claude account: log it in from the page shown here"
            onClick={() => setAdding(true)}
          >
            + Account
          </button>
        )}
      </div>
      {accounts.accounts.map(
        (a) =>
          logins[a.id] && (
            <LoginBox key={`${a.id}-${logins[a.id].url ?? ''}`} account={a} login={logins[a.id]} />
          ),
      )}
    </>
  );
}

/**
 * Top-left of the office: the provider's plan usage (fork redesign after Claude's own
 * Account & Usage panel): a small card named for the provider (e.g. Claude Code), one row
 * per window with the share USED, a thin bar and when it resets: the 5-hour session, the
 * week, any per-model week (e.g. Fable) and a spend cap when the plan has one.
 */
export function UsageBars({ limits: providerLimits, providerName, mobile }: UsageBarsProps) {
  const now = useNow(USAGE_BAR_TICK_MS);
  // Fork: with Claude accounts known, the bars are the picked account's.
  const { accounts, account, limits } = useShownLimits(providerLimits);
  const session = usageBarView(limits?.fiveHour, now);
  const weekly = usageBarView(limits?.sevenDay, now);
  const models = (limits?.modelWeekly ?? []).map((w) => ({
    label: w.label ?? '',
    view: usageBarView(w, now),
  }));
  const spend = limits?.spendLimit ? usageBarView(limits.spendLimit, now) : null;
  // Fork: Codex's plan usage too, under Claude's (the server reads it from Codex's rollouts).
  const codex = useSyncExternalStore(subscribeUsage, () => usageEntry('codex')).limits;
  // Folded (remembered per browser): to its header line on a phone, to the corner
  // button (UsageMiniButton) on a desktop.
  const folded = useFolded();
  const toggle = () => setFolded(!folded);
  const usedPct = (v: UsageBarView) =>
    v.remaining === null ? '--' : `${Math.round((1 - v.remaining) * 100)}%`;
  if (folded && !mobile) return null;

  return (
    <div
      className={`usage-card absolute z-10 ${mobile ? 'mobile-safe-top' : 'top-8'} ${
        mobile && folded ? 'usage-card-compact' : ''
      }`}
      style={{ left: USAGE_BARS_LEFT_PX }}
      title={freshnessLabel(limits?.updatedAt, now, providerName)}
    >
      <button type="button" className="usage-head" onClick={toggle} aria-expanded={!folded}>
        <span className="usage-logo" aria-hidden />
        <span className="usage-provider" data-no-translate>
          {/* Fork: a folded phone card names the account only (the provider is the logo). */}
          {!(mobile && folded && account) && providerName}
          {account && <span className="usage-acct-cur">{account.name}</span>}
        </span>
        {folded && (
          <span className="usage-folded" data-no-translate>
            {usedPct(session)} · {usedPct(weekly)}
          </span>
        )}
        <span className="usage-chev" aria-hidden>
          {folded ? '▸' : '▾'}
        </span>
      </button>
      {!folded && (
        <>
          {accounts && <AccountChips current={accounts.current} now={now} />}
          <UsageRow name="Session (5 hours)" view={session} />
          <UsageRow name="Weekly (7 days)" view={weekly} />
          {models.map((m) => (
            <UsageRow key={m.label} name="Weekly" view={m.view} extra={m.label} />
          ))}
          {spend && (
            <UsageRow name="Spend limit" view={spend} extra={dollars(limits?.spendLimit)} />
          )}
          {(codex?.fiveHour || codex?.sevenDay) && (
            <>
              <div
                className="usage-sub"
                data-no-translate
                title={freshnessLabel(codex.updatedAt, now, 'Codex')}
              >
                <span className="usage-logo usage-logo-codex" aria-hidden />
                Codex
              </div>
              <UsageRow name="Session (5 hours)" view={usageBarView(codex.fiveHour, now)} />
              <UsageRow name="Weekly (7 days)" view={usageBarView(codex.sevenDay, now)} />
            </>
          )}
        </>
      )}
    </div>
  );
}

/**
 * Fork (desktop): the usage card's toggle, as a button in the corner column under the
 * record button: the 5-hour session over the week as two tiny bars in the card's
 * colours, the numbers on hover; a click folds or unfolds the card.
 */
export function UsageMiniButton({
  limits: providerLimits,
  providerName,
}: {
  limits: UsageLimits | undefined;
  providerName: string;
}) {
  const now = useNow(USAGE_BAR_TICK_MS);
  const folded = useFolded();
  const { limits } = useShownLimits(providerLimits);
  const used = (v: UsageBarView) => (v.remaining === null ? null : 1 - v.remaining);
  const pct = (u: number | null) => (u === null ? '--' : `${Math.round(u * 100)}%`);
  const session = used(usageBarView(limits?.fiveHour, now));
  const weekly = used(usageBarView(limits?.sevenDay, now));
  const title = isKoreanMode()
    ? `${providerName} 사용량 · 세션 ${pct(session)} · 주간 ${pct(weekly)} (누르면 ${folded ? '펼쳐요' : '접어요'})`
    : `${providerName} usage · session ${pct(session)} · week ${pct(weekly)} (click to ${folded ? 'expand' : 'fold'})`;
  return (
    <Button
      size="icon"
      variant={folded ? 'default' : 'active'}
      onClick={() => setFolded(!folded)}
      aria-pressed={!folded}
      aria-expanded={!folded}
      className="ctl-btn mt-4"
      title={title}
      aria-label={title}
      data-no-translate
    >
      <span className="usage-mini" aria-hidden>
        {[session, weekly].map((u, i) => (
          <span key={i} className="usage-mini-track">
            <span
              className={`usage-fill usage-${levelOf(u)}`}
              style={{ width: `${(u ?? 0) * 100}%` }}
            />
          </span>
        ))}
      </span>
    </Button>
  );
}
