import { describe, expect, it } from 'vitest';

import { CAT_NAP_AFTER_MS, CAT_POSE_FRAME_MS } from '../src/constants.js';
import { catPose, getCharacterSprite } from '../src/office/engine/characters.js';
import type { CatSprites, CharacterSprites } from '../src/office/sprites/spriteData.js';
import { type Character, CharacterState, Direction } from '../src/office/types.js';

const frame = (name: string) => [[name]];
const cat: CatSprites = {
  purr: [frame('purr0'), frame('purr1')],
  groom: [frame('groom0'), frame('groom1')],
  nap: [frame('nap0'), frame('nap1')],
  meow: frame('meow'),
};

function ch(over: Partial<Character>): Character {
  return {
    state: CharacterState.TYPE,
    isActive: false,
    isSubagent: false,
    bubbleType: null,
    ...over,
  } as Character;
}

const NOW = 10 * CAT_NAP_AFTER_MS; // an even beat: the first frame of each pair
const name = (pose: unknown) => (pose as string[][] | null)?.[0][0] ?? null;

describe('catPose', () => {
  it('purrs while petted, even at work', () => {
    expect(name(catPose(ch({ isActive: true, pettedUntil: NOW + 1 }), cat, NOW))).toBe('purr0');
  });

  it('keeps its ordinary pose while working', () => {
    expect(catPose(ch({ isActive: true }), cat, NOW)).toBeNull();
  });

  it('purrs over a finished turn and meows (between ordinary frames) when it needs an answer', () => {
    expect(name(catPose(ch({ bubbleType: 'waiting' }), cat, NOW))).toBe('purr0');
    expect(catPose(ch({ bubbleType: 'permission' }), cat, NOW)).toBeNull();
    expect(name(catPose(ch({ bubbleType: 'permission' }), cat, NOW + CAT_POSE_FRAME_MS))).toBe(
      'meow',
    );
  });

  it("walks sideways on the pet's wide frames, in the pet's order (fork)", () => {
    const side = {
      right: [frame('r0'), frame('r1'), frame('r2')],
      left: [frame('l0'), frame('l1'), frame('l2')],
    };
    const sprites = { walk: {}, cat: { ...cat, sideWalk: side } } as unknown as CharacterSprites;
    const walking = (dir: Direction, f: number) =>
      name(
        getCharacterSprite(
          ch({ state: CharacterState.WALK, dir, frame: f, isActive: true }),
          sprites,
        ),
      );
    expect([0, 1, 2, 3].map((f) => walking(Direction.RIGHT, f))).toEqual(['r1', 'r0', 'r2', 'r0']);
    expect(walking(Direction.LEFT, 2)).toBe('l2');
  });

  it('naps after a long rest in its chair, grooms while standing about', () => {
    expect(catPose(ch({ restSince: NOW - 1000 }), cat, NOW)).toBeNull();
    expect(name(catPose(ch({ restSince: NOW - CAT_NAP_AFTER_MS - 1 }), cat, NOW))).toBe('nap0');
    expect(name(catPose(ch({ state: CharacterState.IDLE }), cat, NOW))).toBe('groom0');
  });
});
