import { describe, expect, it } from 'vitest';

import { translateKo } from '../src/i18n/ko.js';

describe('translateKo', () => {
  it('translates exact UI strings and keeps surrounding whitespace', () => {
    expect(translateKo('Settings')).toBe('설정');
    expect(translateKo('  Needs approval ')).toBe('  승인 필요 ');
  });

  it('translates labels with a variable part', () => {
    expect(translateKo('Reading foo.ts')).toBe('foo.ts 읽는 중');
    expect(translateKo('Running: git status')).toBe('실행: git status');
    expect(translateKo('-> researcher')).toBe('→ researcher에게 메시지');
  });

  it('translates the usage bars’ reset times', () => {
    expect(translateKo('resets in 3d 11h')).toBe('3일 11시간 후 초기화');
    expect(translateKo('resets in 2h 14m')).toBe('2시간 14분 후 초기화');
    expect(translateKo('resets in 9m')).toBe('9분 후 초기화');
    expect(translateKo('5-hour limit')).toBe('5시간 한도');
  });

  it('leaves unknown text, Korean text and blanks alone', () => {
    expect(translateKo('my-project')).toBeNull();
    expect(translateKo('설정')).toBeNull();
    expect(translateKo('   ')).toBeNull();
  });

  it('does not treat $ in a file name as a replacement pattern', () => {
    expect(translateKo('Reading $1.ts')).toBe('$1.ts 읽는 중');
  });
});
