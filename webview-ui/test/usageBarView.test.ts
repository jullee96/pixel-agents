import { describe, expect, it } from 'vitest';

import { USAGE_HEART_MAX_BPM } from '../src/constants.js';
import {
  accountState,
  formatDuration,
  freshnessLabel,
  heartBeatPeriodSec,
  usageBarView,
} from '../src/usage/usageBarView.js';

const NOW = 1_800_000_000_000; // ms
const inMs = (ms: number) => (NOW + ms) / 1000; // a resetsAt (seconds) ms from now

describe('usageBarView', () => {
  it('shows the share left and the time to reset', () => {
    expect(
      usageBarView({ usedPercentage: 18, resetsAt: inMs(2 * 3_600_000 + 14 * 60_000) }, NOW),
    ).toEqual({
      remaining: 0.82,
      level: 'ok',
      percent: '82%',
      reset: 'resets in 2h 14m',
    });
  });

  it('warns at half left and turns low at a fifth', () => {
    expect(usageBarView({ usedPercentage: 50, resetsAt: inMs(60_000) }, NOW).level).toBe('warn');
    expect(usageBarView({ usedPercentage: 80, resetsAt: inMs(60_000) }, NOW).level).toBe('low');
    expect(usageBarView({ usedPercentage: 100, resetsAt: inMs(60_000) }, NOW).remaining).toBe(0);
  });

  it('reads a window past its reset time as full, whatever was last reported', () => {
    expect(usageBarView({ usedPercentage: 97, resetsAt: inMs(-1) }, NOW)).toMatchObject({
      remaining: 1,
      level: 'ok',
    });
  });

  it('says so when nothing is known', () => {
    expect(usageBarView(undefined, NOW)).toEqual({
      remaining: null,
      level: 'unknown',
      percent: '--',
      reset: 'no data yet',
    });
  });
});

describe('heartBeatPeriodSec', () => {
  it('beats at full pace with the whole plan left', () => {
    expect(heartBeatPeriodSec(1)).toBeCloseTo(60 / USAGE_HEART_MAX_BPM);
  });

  it('slows in proportion as the plan runs down', () => {
    expect(heartBeatPeriodSec(0.25)).toBeCloseTo(4 * heartBeatPeriodSec(1)!);
  });

  it('has no beat when the plan is empty or unknown', () => {
    expect(heartBeatPeriodSec(0)).toBeNull();
    expect(heartBeatPeriodSec(null)).toBeNull();
  });
});

describe('formatDuration', () => {
  it.each([
    [30_000, '<1m'],
    [9 * 60_000, '9m'],
    [3_600_000, '1h'],
    [(2 * 60 + 14) * 60_000, '2h 14m'],
    [(3 * 24 + 4) * 3_600_000 + 59_000, '3d 4h'],
    [2 * 24 * 3_600_000, '2d'],
  ])('%i ms → %s', (ms, text) => {
    expect(formatDuration(ms)).toBe(text);
  });
});

describe('freshnessLabel', () => {
  it('names the age of the numbers', () => {
    expect(freshnessLabel(NOW - 10_000, NOW, 'Claude Code')).toBe('Updated just now');
    expect(freshnessLabel(NOW - 12 * 60_000, NOW, 'Claude Code')).toBe('Updated 12m ago');
  });

  it('explains where the numbers will come from before any arrive', () => {
    expect(freshnessLabel(undefined, NOW, 'Claude Code')).toBe(
      'Updates once a Claude Code session replies',
    );
  });
});

describe('accountState (fork: Claude account chips)', () => {
  const w = (used: number, ms: number) => ({ usedPercentage: used, resetsAt: inMs(ms) });
  it('is out until the last full window resets', () => {
    expect(
      accountState(
        {
          type: 'usageLimits',
          providerId: 'claude',
          fiveHour: w(100, 3_600_000),
          sevenDay: w(100, 7_200_000),
        },
        NOW,
      ),
    ).toEqual({ kind: 'out', reset: 'resets in 2h' });
  });
  it('is back once every full window has reset', () => {
    expect(
      accountState(
        {
          type: 'usageLimits',
          providerId: 'claude',
          fiveHour: w(100, -60_000),
          sevenDay: w(40, 7_200_000),
        },
        NOW,
      ),
    ).toEqual({ kind: 'back' });
  });
  it('else shows the 5-hour share used, 0 past its reset', () => {
    expect(
      accountState({ type: 'usageLimits', providerId: 'claude', fiveHour: w(37.4, 60_000) }, NOW),
    ).toEqual({ kind: 'used', percent: '37%' });
    expect(
      accountState({ type: 'usageLimits', providerId: 'claude', fiveHour: w(60, -1) }, NOW),
    ).toEqual({ kind: 'used', percent: '0%' });
    expect(accountState(undefined, NOW)).toEqual({ kind: 'unknown' });
  });
});
