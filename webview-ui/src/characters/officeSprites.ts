/**
 * The office wears the cast: profile N is palette N, followed by any char_N.png sprites
 * from external asset directories. Follows the cast store as a subscriber; the store
 * doesn't know about the office. A repeated character's sheet (repeatClothes.ts) is
 * rendered on demand: a profile's with its clothes recoloured, an external sprite
 * hue-turned whole.
 */

import { sheetToDirectionSprites } from '../../../core/src/assets/characterSheet.js';
import { SHEET_FRAMES } from '../../../core/src/assets/seatedFrame.js';
import type { CharacterDirectionSprites } from '../../../core/src/assets/types.js';
import type { CharacterProfile } from '../../../core/src/characterProfiles.js';
import { CAST_OFFICE_SYNC_MS } from '../constants.js';
import { adjustSprite } from '../office/colorize.js';
import { setCatExtras, setCharacterTemplates } from '../office/sprites/spriteData.js';
import type { CastState } from './cast.js';
import { isCatBody } from './cats.js';
import type { CharacterRenderer } from './renderer.js';
import { repeatHueTurn, withRepeatClothes } from './repeatClothes.js';
import { SHEET_H, SHEET_W } from './sheet.js';
import { canBlink } from './slots.js';

/** A composed 128x96 character sheet as the office's per-direction frame sprites. */
export function sheetToOfficeSprites(sheet: Uint8ClampedArray): CharacterDirectionSprites {
  return sheetToDirectionSprites(sheet, SHEET_W);
}

interface CastSource {
  subscribe: (listener: () => void) => () => void;
  getState: () => CastState;
}

/** The reading frames in a sheet row. */
const READ_FRAMES = new Set<number>(SHEET_FRAMES.read);

/** Each sheet's office sprites, converted once (sheets are cached, immutable buffers). */
const converted = new WeakMap<Uint8ClampedArray, CharacterDirectionSprites>();
let external: CharacterDirectionSprites[] = [];
let source: CastSource | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
/** Whether the office has had the cast yet (until then, sync at once). */
let synced = false;

/** A sheet's office sprites, converted once per sheet. */
function officeSpritesOf(sheet: Uint8ClampedArray): CharacterDirectionSprites {
  let set = converted.get(sheet);
  if (!set) {
    set = sheetToOfficeSprites(sheet);
    converted.set(sheet, set);
  }
  return set;
}

/** Reading frames (5, 6 of each row) from `open`, the rest from `shut`. */
function withOpenReading(
  shut: CharacterDirectionSprites,
  open: CharacterDirectionSprites,
): CharacterDirectionSprites {
  const mix = (s: string[][][], o: string[][][]) =>
    s.map((f, i) => (READ_FRAMES.has(i) ? o[i] : f));
  return {
    down: mix(shut.down, open.down),
    up: mix(shut.up, open.up),
    right: mix(shut.right, open.right),
  };
}

/** An external sprite hue-turned whole for its repeat (repeatHueTurn). */
function hueTurned(sprites: CharacterDirectionSprites, repeat: number): CharacterDirectionSprites {
  const shift = { h: repeatHueTurn(repeat), s: 0, b: 0, c: 0 };
  const turn = (frames: string[][][]) => frames.map((frame) => adjustSprite(frame, shift));
  return { down: turn(sprites.down), up: turn(sprites.up), right: turn(sprites.right) };
}

/** The cats' untinted extra-pose rows by body id, handed in once decoded (castStore). */
let catRows: ((body: string) => Uint8ClampedArray | undefined) | null = null;

/** Where the cats' extra poses come from (fork feature); the office re-syncs to show them. */
export function setCatExtraRows(source: (body: string) => Uint8ClampedArray | undefined): void {
  catRows = source;
  schedule(0);
}

/** Each cat profile's extra-pose frames, converted once per profile snapshot. */
const catConverted = new WeakMap<CharacterProfile, string[][][]>();

/** A cat profile's extra poses (CAT_EXTRA_FRAMES) as office sprites; null for anyone else. */
function catExtraSprites(
  renderer: CharacterRenderer,
  profile: CharacterProfile,
): string[][][] | null {
  if (!isCatBody(profile.body)) return null;
  const cached = catConverted.get(profile);
  if (cached) return cached;
  const row = catRows?.(profile.body!);
  if (!row) return null;
  // Lay the rows in a sheet's first two and read them as its down and up rows: the poses,
  // then the side walk, each 32px frame two 16px ones side by side.
  const sheet = new Uint8ClampedArray(SHEET_W * SHEET_H * 4);
  sheet.set(renderer.tintLikeBody(profile, `catextra|${profile.body}`, row));
  const { down, up } = sheetToOfficeSprites(sheet);
  const wide = [0, 1, 2].map((i) => up[2 * i].map((line, y) => [...line, ...up[2 * i + 1][y]]));
  const frames = [...down, ...wide];
  catConverted.set(profile, frames);
  return frames;
}

/** `worn`'s sprites with the eyes shut, or null when `profile` can't blink. */
function blinkSprites(
  renderer: CharacterRenderer,
  profile: CharacterProfile,
  worn: CharacterProfile,
): CharacterDirectionSprites | null {
  if (!canBlink(profile, false)) return null;
  const shut = officeSpritesOf(renderer.sheet({ ...worn, blink: true }));
  if (canBlink(profile, true)) return shut;
  // Bare eyes keep their reading frames open: a blink there would flash the glasses.
  return withOpenReading(shut, officeSpritesOf(renderer.sheet(worn)));
}

function sync(): void {
  timer = null;
  if (!source) return;
  const { renderer, profiles } = source.getState();
  if (!renderer || !profiles.length) return;
  const sprites = profiles.map((p) => officeSpritesOf(renderer.sheet(p)));
  // Fork feature: a cat's extra poses, in its fur colours.
  setCatExtras((palette) => {
    const profile = profiles[palette];
    return profile ? catExtraSprites(renderer, profile) : null;
  });
  // The repeats are drawn from this same cast, so they never fall out of step.
  setCharacterTemplates([...sprites, ...external], (palette, repeat, blink) => {
    const profile = profiles[palette];
    if (profile) {
      const worn = repeat ? withRepeatClothes(profile, repeat) : profile;
      return blink ? blinkSprites(renderer, profile, worn) : officeSpritesOf(renderer.sheet(worn));
    }
    // External char_N.png sprites have no eyes to shut.
    const sprite = blink ? null : external[palette - profiles.length];
    return sprite ? hueTurned(sprite, repeat) : null;
  });
  synced = true;
}

/** Sync after `delay` ms, coalescing with one already scheduled. */
function schedule(delay: number): void {
  if (!timer) timer = setTimeout(sync, delay);
}

/**
 * Keep the office's character sprites in step with the cast: at once for the first cast,
 * then at most every CAST_OFFICE_SYNC_MS while it changes (a drag re-renders often).
 * Returns the unsubscribe.
 */
export function startOfficeSync(cast: CastSource): () => void {
  source = cast;
  let { renderer, profiles } = cast.getState();
  sync();
  const unsubscribe = cast.subscribe(() => {
    const state = cast.getState();
    if (state.renderer === renderer && state.profiles === profiles) return;
    ({ renderer, profiles } = state);
    schedule(synced ? CAST_OFFICE_SYNC_MS : 0);
  });
  return () => {
    unsubscribe();
    if (timer) clearTimeout(timer);
    timer = null;
    if (source === cast) source = null;
  };
}

/** External asset directories' char_N.png, worn after the profiles. */
export function setExternalCharacterSprites(sprites: CharacterDirectionSprites[]): void {
  external = sprites;
  schedule(0);
}
