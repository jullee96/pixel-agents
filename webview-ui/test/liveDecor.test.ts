import { describe, expect, it } from 'vitest';

import { dayPartOf, liveSprite, seasonOf } from '../src/office/sprites/liveDecor.js';

const blank = (w: number, h: number) =>
  Array.from({ length: h }, () => Array.from({ length: w }, () => 'x'));

describe('liveDecor (fork)', () => {
  it('reads the season and the part of the day from the date', () => {
    expect(seasonOf(new Date(2026, 10, 27))).toBe('autumn');
    expect(seasonOf(new Date(2026, 0, 5))).toBe('winter');
    expect(dayPartOf(new Date(2026, 10, 27, 14, 0))).toBe('day');
    expect(dayPartOf(new Date(2026, 10, 27, 23, 0))).toBe('night');
  });

  it('redraws only the clock and the windows, and the clock by the minute', () => {
    expect(liveSprite('DESK', blank(16, 16), new Date())).toBeNull();
    const at3 = liveSprite('WALL_CLOCK', blank(16, 32), new Date(2026, 10, 27, 3, 0));
    const at9 = liveSprite('WALL_CLOCK', blank(16, 32), new Date(2026, 10, 27, 9, 0));
    expect(at3).not.toEqual(at9);
    const day = liveSprite('GLASS_WINDOW', blank(32, 32), new Date(2026, 6, 1, 12, 0));
    const night = liveSprite('GLASS_WINDOW', blank(32, 32), new Date(2026, 6, 1, 23, 0));
    expect(day?.[12][8]).not.toBe(night?.[12][8]);
  });
});
