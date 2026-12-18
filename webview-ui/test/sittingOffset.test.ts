import { describe, expect, it } from 'vitest';

import { CHARACTER_SITTING_OFFSET_PX } from '../src/constants.js';
import { sittingOffsetPx } from '../src/office/engine/characters.js';
import { type Character, CharacterState } from '../src/office/types.js';

const ch = (over: Partial<Character>) => ({ state: CharacterState.TYPE, ...over }) as Character;

describe('sittingOffsetPx (fork)', () => {
  it('sinks seated agents into the chair, and lower still behind a desk', () => {
    expect(sittingOffsetPx(ch({}))).toBe(CHARACTER_SITTING_OFFSET_PX);
    expect(sittingOffsetPx(ch({ behindDeskPx: 8 }))).toBe(CHARACTER_SITTING_OFFSET_PX + 8);
  });

  it('leaves standing agents where they are', () => {
    expect(sittingOffsetPx(ch({ state: CharacterState.IDLE, behindDeskPx: 8 }))).toBe(0);
  });
});
