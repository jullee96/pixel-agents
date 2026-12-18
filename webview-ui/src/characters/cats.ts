/**
 * Cats (fork feature). A cat is a body in the wardrobe (art/body/cat_<breed>.png, its fur
 * colourways in wardrobe.json) that wears nothing else; its cat-only poses (purr, groom,
 * nap, meow) live in catExtras/cat_<breed>.png, outside art/ because the wardrobe insists
 * every sheet there is 128x96. DOM-free.
 */

export const CAT_BODY_PREFIX = 'cat_';

/** Whether a body id is a cat's. */
export function isCatBody(body: string | null | undefined): boolean {
  return typeof body === 'string' && body.startsWith(CAT_BODY_PREFIX);
}

/** The cat-only poses' frames in a catExtras sheet's first row (16x32 frames). Its second
 *  row holds the side walk, 3 frames 32px wide (the Gitcat pet's, which the cats are
 *  drawn from), read as office frames 8-10. */
export const CAT_EXTRA_FRAMES = {
  purr: [0, 1],
  groom: [2, 3],
  nap: [4, 5],
  meow: 6,
  sideWalk: [8, 9, 10],
} as const;
