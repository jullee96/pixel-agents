import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let tmpBase: string;

vi.mock('os', async () => {
  const actual = await vi.importActual<typeof import('os')>('os');
  return { ...actual, homedir: () => tmpBase };
});

const {
  limitFallbackAccount,
  recordUsageReport,
  usageLimitsMessage,
  usageSnapshotMessages,
  resetUsageLimitsCacheForTests,
} = await import('../src/usageLimits.js');
const { normalizeClaudeUsageReport, normalizeClaudeContextReport } =
  await import('../src/providers/hook/claude/claudeUsageBridge.js');
const { claudeProvider } = await import('../src/providers/index.js');
const { USAGE_UNCHANGED_REFRESH_MS } = await import('../src/constants.js');
const { usageFromGetUsage } = await import('../src/providers/hook/claude/claudeUsagePoll.js');

describe('usageFromGetUsage (fork)', () => {
  it("reads Claude Code's /usage answer, per-model weekly windows included", () => {
    const answer = {
      rate_limits: {
        five_hour: { utilization: 5, resets_at: '2026-11-27T06:10:00.420166+00:00' },
        seven_day: { utilization: 55, resets_at: '2026-11-29T07:00:00+00:00' },
        seven_day_opus: null,
        model_scoped: [
          { display_name: 'Fable', utilization: 0, resets_at: '2026-11-29T07:00:00+00:00' },
          { display_name: 'Unknown', utilization: null, resets_at: null },
        ],
      },
    };
    expect(usageFromGetUsage(answer)).toEqual({
      fiveHour: { usedPercentage: 5, resetsAt: 1795759800 },
      sevenDay: { usedPercentage: 55, resetsAt: 1795935600 },
      modelWeekly: [{ usedPercentage: 0, resetsAt: 1795935600, label: 'Fable' }],
    });
  });

  it('is null without any window', () => {
    expect(usageFromGetUsage(null)).toBeNull();
    expect(usageFromGetUsage({ rate_limits: null })).toBeNull();
  });
});

const report = (fiveHour?: number, sevenDay?: number) => ({
  rate_limits: {
    ...(fiveHour !== undefined
      ? { five_hour: { used_percentage: fiveHour, resets_at: 1_900_000_000 } }
      : {}),
    ...(sevenDay !== undefined
      ? { seven_day: { used_percentage: sevenDay, resets_at: 1_900_500_000 } }
      : {}),
  },
});

describe('normalizeClaudeUsageReport', () => {
  it('reads both windows', () => {
    expect(normalizeClaudeUsageReport(report(42, 18))).toEqual({
      fiveHour: { usedPercentage: 42, resetsAt: 1_900_000_000 },
      sevenDay: { usedPercentage: 18, resetsAt: 1_900_500_000 },
    });
  });

  it('keeps a window present on its own, and clamps percentages to 0-100', () => {
    expect(normalizeClaudeUsageReport(report(undefined, 140))).toEqual({
      sevenDay: { usedPercentage: 100, resetsAt: 1_900_500_000 },
    });
  });

  it('reads the spend cap with its dollars, alone or beside the rate windows', () => {
    const spend_limit = {
      used_percentage: 62.8,
      resets_at: 1_901_000_000,
      used_usd: 314.12,
      limit_usd: 500,
      period: 'monthly',
    };
    expect(normalizeClaudeUsageReport({ rate_limits: { spend_limit } })).toEqual({
      spendLimit: { usedPercentage: 62.8, resetsAt: 1_901_000_000, usedUsd: 314.12, limitUsd: 500 },
    });
  });

  it.each([
    ['no body', null],
    ['no rate_limits', { cwd: '/x' }],
    ['no windows', { rate_limits: {} }],
    [
      'a non-numeric percentage',
      { rate_limits: { five_hour: { used_percentage: '4', resets_at: 1 } } },
    ],
    ['no reset time', { rate_limits: { five_hour: { used_percentage: 4 } } }],
  ])('rejects %s', (_label, raw) => {
    expect(normalizeClaudeUsageReport(raw)).toBeNull();
  });
});

describe('normalizeClaudeContextReport', () => {
  const body = (window: unknown, sessionId: unknown = 'sess-1') => ({
    session_id: sessionId,
    context_window: window,
  });

  it("reads the session's share and window", () => {
    expect(
      normalizeClaudeContextReport(body({ used_percentage: 8, context_window_size: 1_000_000 })),
    ).toEqual({ sessionId: 'sess-1', usedPercentage: 8, windowTokens: 1_000_000 });
  });

  it.each([
    ['no session', body({ used_percentage: 8, context_window_size: 200_000 }, null)],
    ['a null share (early in a session)', body({ used_percentage: null, context_window_size: 1 })],
    ['no window size', body({ used_percentage: 8 })],
    ['no context_window', { session_id: 'sess-1' }],
  ])('rejects %s', (_label, raw) => {
    expect(normalizeClaudeContextReport(raw)).toBeNull();
  });
});

describe('recordUsageReport', () => {
  beforeEach(() => {
    tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'pxl-usage-'));
    resetUsageLimitsCacheForTests();
  });

  afterEach(() => {
    fs.rmSync(tmpBase, { recursive: true, force: true });
  });

  it('stores a report and survives a restart', () => {
    expect(recordUsageReport(claudeProvider, report(42, 18), 1000)).toBe(true);

    resetUsageLimitsCacheForTests(); // a new server process
    expect(usageLimitsMessage('claude')).toEqual({
      type: 'usageLimits',
      providerId: 'claude',
      fiveHour: { usedPercentage: 42, resetsAt: 1_900_000_000 },
      sevenDay: { usedPercentage: 18, resetsAt: 1_900_500_000 },
      updatedAt: 1000,
    });
  });

  it('drops an identical report until the last word is old', () => {
    recordUsageReport(claudeProvider, report(42, 18), 1000);
    expect(recordUsageReport(claudeProvider, report(42, 18), 2000)).toBe(false);
    expect(usageLimitsMessage('claude').updatedAt).toBe(1000);
    expect(
      recordUsageReport(claudeProvider, report(42, 18), 1000 + USAGE_UNCHANGED_REFRESH_MS),
    ).toBe(true);
  });

  it('passes on a report that moved the numbers at once', () => {
    recordUsageReport(claudeProvider, report(42, 18), 1000);
    expect(recordUsageReport(claudeProvider, report(43, 18), 1001)).toBe(true);
  });

  it('keeps a window the newest report leaves out', () => {
    recordUsageReport(claudeProvider, report(42, 18), 1000);
    recordUsageReport(claudeProvider, report(undefined, 20), 2000);
    expect(usageLimitsMessage('claude')).toMatchObject({
      fiveHour: { usedPercentage: 42 },
      sevenDay: { usedPercentage: 20 },
    });
  });

  it('ignores a malformed report', () => {
    expect(recordUsageReport(claudeProvider, { rate_limits: 'lots' }, 1000)).toBe(false);
    expect(usageLimitsMessage('claude')).toEqual({ type: 'usageLimits', providerId: 'claude' });
  });

  it('reads a corrupt file as nothing known', () => {
    fs.mkdirSync(path.join(tmpBase, '.pixel-agents'), { recursive: true });
    fs.writeFileSync(path.join(tmpBase, '.pixel-agents', 'usage-limits.json'), '{ nope');
    expect(usageLimitsMessage('claude')).toEqual({ type: 'usageLimits', providerId: 'claude' });
  });

  it('snapshots each bridged provider: its install state, then its usage', () => {
    recordUsageReport(claudeProvider, report(42, 18), 1000);
    expect(usageSnapshotMessages()).toEqual([
      {
        type: 'usageBridgeStatus',
        providerId: 'claude',
        providerName: 'Claude Code',
        installed: false,
        disclosure: claudeProvider.usageBridge!.disclosure,
      },
      usageLimitsMessage('claude'),
    ]);
  });
});

describe('limitFallbackAccount (fork)', () => {
  const BEFORE_RESET_MS = 1_800_000_000_000;
  const login = (dir: string) => {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, '.credentials.json'), '{"claudeAiOauth":{}}');
  };

  beforeEach(() => {
    tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'pxl-fallback-'));
    resetUsageLimitsCacheForTests();
    login(path.join(tmpBase, '.claude'));
    login(path.join(tmpBase, '.pixel-agents', 'claude-accounts', 'p1'));
    fs.writeFileSync(
      path.join(tmpBase, '.pixel-agents', 'claude-accounts.json'),
      JSON.stringify({ current: 'default', accounts: [{ id: 'p1', name: 'personal' }] }),
    );
  });

  afterEach(() => {
    fs.rmSync(tmpBase, { recursive: true, force: true });
  });

  it('moves off an account at its limit to one with room, and back once it resets', () => {
    recordUsageReport(claudeProvider, report(100, 40), 1000, 'claude');
    recordUsageReport(claudeProvider, report(10, 10), 1000, 'claude:p1');
    expect(limitFallbackAccount(BEFORE_RESET_MS)).toBe('p1');
    expect(limitFallbackAccount(2_000_000_000_000)).toBeNull(); // its windows reset: stay
  });

  it('stays while the account has room, or when every account is spent', () => {
    recordUsageReport(claudeProvider, report(99, 99), 1000, 'claude');
    expect(limitFallbackAccount(BEFORE_RESET_MS)).toBeNull();
    recordUsageReport(claudeProvider, report(40, 100), 2000, 'claude');
    recordUsageReport(claudeProvider, report(100, 10), 2000, 'claude:p1');
    expect(limitFallbackAccount(BEFORE_RESET_MS)).toBeNull();
  });

  it('never picks an account that is logged out', () => {
    fs.rmSync(path.join(tmpBase, '.pixel-agents', 'claude-accounts', 'p1', '.credentials.json'));
    recordUsageReport(claudeProvider, report(100, 40), 1000, 'claude');
    expect(limitFallbackAccount(BEFORE_RESET_MS)).toBeNull();
  });
});
