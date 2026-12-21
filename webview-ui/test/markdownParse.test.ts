import { describe, expect, it } from 'vitest';

import { isMermaid, parseInline, parseMarkdown } from '../src/components/markdownParse.js';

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

  it('keeps a mermaid fence whole, to be drawn', () => {
    const diagram = ['graph TD', '  A[시작] --> B{OK?}', '', '  %% a comment', '  B -->|예| C'];
    const blocks = parseMarkdown(['보세요:', '```mermaid', ...diagram, '```', 'after'].join('\n'));
    expect(blocks.map((b) => b.t)).toEqual(['p', 'code', 'p']);
    expect(blocks[1]).toEqual({ t: 'code', lang: 'mermaid', v: diagram.join('\n') });
    expect(blocks.map(isMermaid)).toEqual([false, true, false]);
  });

  it('knows a mermaid fence by its language only', () => {
    const langs = (text: string) => parseMarkdown(text).map(isMermaid);
    expect(langs('~~~Mermaid\nsequenceDiagram\n~~~')).toEqual([true]);
    // An unclosed fence (a message still being written) is still one.
    expect(langs('```mermaid\ngraph LR\n  A-->B')).toEqual([true]);
    expect(langs('```\ngraph TD\n```')).toEqual([false]);
    expect(langs('```mmd\ngraph TD\n```')).toEqual([false]);
    expect(langs('mermaid')).toEqual([false]);
  });
});

describe('parseInline file paths (fork: the file viewer)', () => {
  const files = (text: string) =>
    parseInline(text).flatMap((n) => (n.t === 'file' ? [n.path] : []));

  it('finds an absolute Markdown or HTML path in prose, without trailing punctuation', () => {
    expect(parseInline('열어 보세요: /home/user/work/demo/index.html.')).toEqual([
      { t: 'text', v: '열어 보세요: ' },
      {
        t: 'file',
        path: '/home/user/work/demo/index.html',
        c: [{ t: 'text', v: '/home/user/work/demo/index.html' }],
      },
      { t: 'text', v: '.' },
    ]);
    expect(files('(/a/b/보고서.md)를 보세요, /a/c.markdown: 그리고 /a/d.htm')).toEqual([
      '/a/b/보고서.md',
      '/a/c.markdown',
      '/a/d.htm',
    ]);
    expect(files('/home/x/README.md를 고쳤어요')).toEqual(['/home/x/README.md']);
  });

  it('opens a path written as code or as a link target', () => {
    expect(parseInline('`/home/x/plan.md`')).toEqual([
      { t: 'file', path: '/home/x/plan.md', c: [{ t: 'code', v: '/home/x/plan.md' }] },
    ]);
    expect(parseInline('[계획](/home/x/plan.md)')).toEqual([
      { t: 'file', path: '/home/x/plan.md', c: [{ t: 'text', v: '계획' }] },
    ]);
  });

  it('leaves other paths and URLs alone', () => {
    expect(files('src/a.md ./b.md ~/c.md /d/e.ts /f/g.md.bak /h/i.mdx /j/k.md-old')).toEqual([]);
    expect(files('`/a/b.md and more` `cd /x`')).toEqual([]);
    const url = parseInline('https://x.io/docs/a.md');
    expect(url).toEqual([
      {
        t: 'link',
        href: 'https://x.io/docs/a.md',
        c: [{ t: 'text', v: 'https://x.io/docs/a.md' }],
      },
    ]);
  });
});
