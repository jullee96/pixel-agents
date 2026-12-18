/**
 * Decor that follows the real world (fork feature): the wall clock shows the time, the
 * windows show the sky of the hour (dawn, day, dusk, night) and the season outside (spring
 * petals, summer leaves, autumn leaves, winter snow). Drawn over the furniture's own art
 * (tools/fork-art/generate.py's GLASS_WINDOW and WALL_CLOCK). DOM-free.
 */

import type { SpriteData } from '../types.js';

/** The window art's two panes: x of each pane's left column, and their shared box. */
const PANE_XS = [2, 17];
const PANE_W = 13;
const PANE_TOP = 5;
const PANE_BOTTOM = 26;
/** The clock face's centre and hands. */
const CLOCK_CX = 7;
const CLOCK_CY = 14;
const CLOCK_FACE = { x0: 3, y0: 10, x1: 12, y1: 19 };

type Season = 'spring' | 'summer' | 'autumn' | 'winter';
type DayPart = 'night' | 'dawn' | 'day' | 'dusk';

export function seasonOf(d: Date): Season {
  const m = d.getMonth() + 1;
  if (m >= 3 && m <= 5) return 'spring';
  if (m >= 6 && m <= 8) return 'summer';
  if (m >= 9 && m <= 11) return 'autumn';
  return 'winter';
}

export function dayPartOf(d: Date): DayPart {
  const h = d.getHours() + d.getMinutes() / 60;
  if (h >= 5 && h < 7) return 'dawn';
  if (h >= 7 && h < 17.5) return 'day';
  if (h >= 17.5 && h < 19.5) return 'dusk';
  return 'night';
}

const SKY: Record<DayPart, [string, string]> = {
  night: ['#141b36', '#26315c'],
  dawn: ['#9db8e8', '#f6c49a'],
  day: ['#8ec9ff', '#d4ecff'],
  dusk: ['#6f63a8', '#f29d6b'],
};
const CITY: Record<DayPart, string> = {
  night: '#2a3152',
  dawn: '#8a92b8',
  day: '#9bb6e0',
  dusk: '#5d5486',
};

/** A stable pseudo-random 0-1 from a few integers. */
function hash(...n: number[]): number {
  let h = 2166136261;
  for (const v of n) h = Math.imul(h ^ v, 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

function mix(a: string, b: string, t: number): string {
  const p = (s: string, i: number) => parseInt(s.slice(1 + i * 2, 3 + i * 2), 16);
  const c = [0, 1, 2].map((i) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * t));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/** One pane's view, `PANE_W` x (PANE_BOTTOM - PANE_TOP + 1), at `d`. */
function paneView(d: Date, pane: number): string[][] {
  const part = dayPartOf(d);
  const season = seasonOf(d);
  const h = PANE_BOTTOM - PANE_TOP + 1;
  const [top, bottom] = SKY[part];
  const rows: string[][] = [];
  for (let y = 0; y < h; y++) {
    const sky = mix(top, bottom, y / (h - 1));
    rows.push(Array.from({ length: PANE_W }, () => sky));
  }
  const set = (x: number, y: number, c: string) => {
    if (x >= 0 && x < PANE_W && y >= 0 && y < h) rows[y][x] = c;
  };
  // Stars at night; the sun by day, low at dawn and dusk; the moon at night.
  if (part === 'night') {
    for (let i = 0; i < 6; i++)
      set(Math.floor(hash(pane, i, 1) * PANE_W), Math.floor(hash(pane, i, 2) * 10), '#e8ecff');
    if (pane === 1) {
      set(9, 3, '#f4f1d0');
      set(10, 3, '#f4f1d0');
      set(9, 4, '#f4f1d0');
      set(10, 4, '#e0dcb0');
    }
  } else if (pane === 0) {
    const sy = part === 'day' ? 3 : 10;
    for (const [dx, dy] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ])
      set(4 + dx, sy + dy, part === 'day' ? '#ffe680' : '#ffb36b');
  }
  // The city: building silhouettes along the bottom, lit windows at night.
  const city = CITY[part];
  for (const [bx, bh] of [
    [0, 5],
    [3, 7],
    [6, 4],
    [8, 6],
    [11, 5],
  ] as const) {
    for (let y = h - bh; y < h; y++) {
      for (let x = bx; x < Math.min(PANE_W, bx + 2); x++) set(x, y, city);
    }
    if (part === 'night' || part === 'dusk') {
      for (let y = h - bh + 1; y < h - 1; y += 2)
        if (hash(pane, bx, y) > 0.45) set(bx, y, '#ffd86b');
    }
    // Snow on the roofs in winter.
    if (season === 'winter') set(bx, h - bh, '#ffffff');
  }
  // The season outside: a branch in the corner, and what falls past the glass.
  const branch = { spring: '#f4a7c0', summer: '#4f9d5a', autumn: '#e0783a', winter: '#ffffff' }[
    season
  ];
  const branchDark = { spring: '#d97a9c', summer: '#2f7a40', autumn: '#b5502a', winter: '#d8e2ef' }[
    season
  ];
  if (season !== 'winter') {
    for (let x = 0; x < 6; x++)
      for (let y = 0; y < 3 - Math.floor(x / 2); y++)
        set(pane === 0 ? x : PANE_W - 1 - x, y, (x + y) % 2 ? branch : branchDark);
  }
  const minute = d.getHours() * 60 + d.getMinutes();
  for (let i = 0; i < 7; i++) {
    const x = Math.floor(hash(pane, i, 7) * PANE_W);
    const y = (Math.floor(hash(pane, i, 8) * h) + minute) % (h - 4);
    if (season === 'winter') set(x, y, '#ffffff');
    else if (season === 'spring' && i < 4) set(x, y, '#f9c5d5');
    else if (season === 'autumn' && i < 4) set(x, y, i % 2 ? '#e0783a' : '#d4a23a');
  }
  return rows;
}

function windowSprite(base: SpriteData, d: Date): SpriteData {
  const out = base.map((row) => [...row]);
  PANE_XS.forEach((x0, pane) => {
    const view = paneView(d, pane);
    for (let y = PANE_TOP; y <= PANE_BOTTOM; y++) {
      for (let x = 0; x < PANE_W; x++) {
        if (out[y]?.[x0 + x] !== undefined && out[y][x0 + x] !== '')
          out[y][x0 + x] = view[y - PANE_TOP][x];
      }
    }
  });
  return out;
}

/** Points on the line from (x0, y0) to (x1, y1). */
function line(x0: number, y0: number, x1: number, y1: number): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= n; i++)
    pts.push([Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n)]);
  return pts;
}

function clockSprite(base: SpriteData, d: Date): SpriteData {
  const out = base.map((row) => [...row]);
  const face = out[CLOCK_CY]?.[CLOCK_CX + 3] || '#ffffff';
  // Clear the drawn hands, keep the rim.
  for (let y = CLOCK_FACE.y0; y <= CLOCK_FACE.y1; y++) {
    for (let x = CLOCK_FACE.x0; x <= CLOCK_FACE.x1; x++) {
      const dx = x - CLOCK_CX - 0.5;
      const dy = y - CLOCK_CY - 0.5;
      if (dx * dx + dy * dy <= 16 && out[y][x] !== '') out[y][x] = face;
    }
  }
  const minutes = d.getMinutes() + d.getSeconds() / 60;
  const hours = (d.getHours() % 12) + minutes / 60;
  const hand = (turns: number, len: number, color: string) => {
    const a = turns * Math.PI * 2 - Math.PI / 2;
    for (const [x, y] of line(
      CLOCK_CX,
      CLOCK_CY,
      CLOCK_CX + Math.round(Math.cos(a) * len),
      CLOCK_CY + Math.round(Math.sin(a) * len),
    )) {
      if (out[y]?.[x] !== undefined && out[y][x] !== '') out[y][x] = color;
    }
  };
  hand(hours / 12, 2, '#202124');
  hand(minutes / 60, 4, '#ea4335');
  return out;
}

const cache = new Map<string, SpriteData>();

/** The live version of a furniture piece's sprite at `d`, or null for any other piece. */
export function liveSprite(type: string | undefined, base: SpriteData, d: Date): SpriteData | null {
  if (type !== 'GLASS_WINDOW' && type !== 'WALL_CLOCK') return null;
  const key =
    type === 'WALL_CLOCK'
      ? `clock|${d.getHours()}:${d.getMinutes()}`
      : `window|${seasonOf(d)}|${d.getHours()}:${d.getMinutes()}`;
  let sprite = cache.get(key);
  if (!sprite) {
    if (cache.size > 64) cache.clear();
    sprite = type === 'WALL_CLOCK' ? clockSprite(base, d) : windowSprite(base, d);
    cache.set(key, sprite);
  }
  return sprite;
}
