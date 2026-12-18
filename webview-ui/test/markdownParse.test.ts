import { describe, expect, it } from 'vitest';

import { parseInline, parseMarkdown } from '../src/components/markdownParse.js';

describe('parseMarkdown (fork)', () => {
  it('reads the blocks agents write', () => {
    const blocks = parseMarkdown(
      [
        '## PGW가 제공하는 것',
        '',
        '**정의된 것**',
        '- **API → Gateway**',
        '  - zone-event: `API-009`',
        '1. first',
        '',
        '| a | b |',
        '|---|---|',
        '| 1 | 2 |',
        '',
        '> quoted',
        '```ts',
        'const x = 1;',
        '```',
      ].join('\n'),
    );
    expect(blocks.map((b) => b.t)).toEqual(['h', 'p', 'list', 'list', 'table', 'quote', 'code']);
    const nested = blocks[2];
    expect(nested.t === 'list' && nested.items.map((i) => i.depth)).toEqual([0, 1]);
    expect(blocks[6]).toEqual({ t: 'code', lang: 'ts', v: 'const x = 1;' });
  });

  it('ends a list at an indented code fence', () => {
    const blocks = parseMarkdown(['- run this:', '  ```', '  cd x', '  ```'].join('\n'));
    expect(blocks.map((b) => b.t)).toEqual(['list', 'code']);
  });

  it('makes no link of an unsafe scheme', () => {
    expect(parseInline('[x](javascript:alert(1))')).toEqual([
      { t: 'text', v: '[x](javascript:alert(1)' },
      { t: 'text', v: ')' },
    ]);
  });

  it('reads inline bold, code, links and leaves snake_case alone', () => {
    expect(parseInline('**b** `c` [l](https://x.io) a_b_c')).toEqual([
      { t: 'strong', c: [{ t: 'text', v: 'b' }] },
      { t: 'text', v: ' ' },
      { t: 'code', v: 'c' },
      { t: 'text', v: ' ' },
      { t: 'link', href: 'https://x.io', c: [{ t: 'text', v: 'l' }] },
      { t: 'text', v: ' a_b_c' },
    ]);
  });
});
