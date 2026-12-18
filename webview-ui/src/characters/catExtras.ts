/**
 * The cats' extra poses (fork feature): catExtras/cat_<breed>.png, 128x64: a row of 16x32
 * pose frames and a row of 32px-wide side-walk frames (CAT_EXTRA_FRAMES), inlined like the wardrobe's art and decoded once.
 */

import { decodePng } from './loadWardrobe.js';

const pngs = import.meta.glob<string>('./catExtras/*.png', {
  eager: true,
  query: '?inline',
  import: 'default',
});

let extras: ReadonlyMap<string, Uint8ClampedArray> | null = null;
let loading: Promise<void> | null = null;

/** Decode the extra poses (once); resolves when they can be read. */
export function loadCatExtras(): Promise<void> {
  loading ??= Promise.all(
    Object.entries(pngs).map(
      async ([file, url]) =>
        [
          file.replace(/^\.\/catExtras\//, '').replace(/\.png$/, ''),
          (await decodePng(url)).data,
        ] as const,
    ),
  ).then((entries) => {
    extras = new Map(entries);
  });
  return loading;
}

/** A cat body's extra-pose rows, untinted, once loaded. */
export function catExtraPixels(body: string): Uint8ClampedArray | undefined {
  return extras?.get(body);
}
