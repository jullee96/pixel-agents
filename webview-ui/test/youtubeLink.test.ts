import { describe, expect, it } from 'vitest';

import { parseYoutubeLink } from '../src/music/youtubeLink.js';

describe('parseYoutubeLink', () => {
  it('reads playlist links from YouTube and YouTube Music', () => {
    expect(parseYoutubeLink('https://music.youtube.com/playlist?list=PLabc_123')).toEqual({
      list: 'PLabc_123',
    });
    expect(parseYoutubeLink('https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PLx')).toEqual({
      list: 'PLx',
    });
  });

  it('reads single videos and bare ids', () => {
    expect(parseYoutubeLink('https://youtu.be/dQw4w9WgXcQ')).toEqual({ video: 'dQw4w9WgXcQ' });
    expect(parseYoutubeLink('dQw4w9WgXcQ')).toEqual({ video: 'dQw4w9WgXcQ' });
    expect(parseYoutubeLink('PLabc_123')).toEqual({ list: 'PLabc_123' });
  });

  it('rejects anything else', () => {
    expect(parseYoutubeLink('hello')).toBeNull();
    expect(parseYoutubeLink('https://example.com/page')).toBeNull();
    expect(parseYoutubeLink('  ')).toBeNull();
  });
});
