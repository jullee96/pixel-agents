/**
 * A small Markdown reader for the chat window (fork feature): the subset agents write
 * (headings, lists, quotes, code, tables, bold/italic/code/links inline). It builds plain
 * data that Markdown.tsx turns into React elements, so no HTML string is ever injected.
 * DOM-free (Node-tested).
 */

export type Inline =
  | { t: 'text'; v: string }
  | { t: 'code'; v: string }
  | { t: 'strong'; c: Inline[] }
  | { t: 'em'; c: Inline[] }
  | { t: 'del'; c: Inline[] }
  | { t: 'link'; href: string; c: Inline[] }
  /** An absolute path to a Markdown or HTML file: opens in the chat's file viewer. */
  | { t: 'file'; path: string; c: Inline[] };

export interface ListItem {
  depth: number;
  ordered: boolean;
  /** The number an ordered item shows. */
  n: number;
  c: Inline[];
}

export type Block =
  | { t: 'h'; level: number; c: Inline[] }
  | { t: 'p'; lines: Inline[][] }
  | { t: 'code'; lang: string; v: string }
  | { t: 'quote'; c: Block[] }
  | { t: 'list'; items: ListItem[] }
  | { t: 'table'; head: Inline[][]; rows: Inline[][][] }
  | { t: 'hr' };

const INLINE =
  /(`+)([\s\S]*?[^`])\1(?!`)|\*\*([\s\S]+?)\*\*|~~([\s\S]+?)~~|\*([^*\s][^*]*?)\*|\[([^\]]+)\]\(([^)\s]+)\)|(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])|(?<![\w~.:/-])(\/[^\s<>()`'"|*[\]{}]*?\.(?:md|markdown|html?))(?![\w/-]|\.\w)/g;

const SAFE_HREF = /^(https?:|mailto:)/i;
/** A whole code span or link target that is a viewable file's absolute path. */
const VIEWABLE_PATH = /^\/\S*\.(?:md|markdown|html?)$/;

/** Inline Markdown in one line of text. */
export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  let at = 0;
  for (const m of text.matchAll(INLINE)) {
    if (m.index > at) out.push({ t: 'text', v: text.slice(at, m.index) });
    if (m[2] !== undefined) {
      const v = m[2].trim() || m[2];
      out.push(
        VIEWABLE_PATH.test(v) ? { t: 'file', path: v, c: [{ t: 'code', v }] } : { t: 'code', v },
      );
    } else if (m[3] !== undefined) out.push({ t: 'strong', c: parseInline(m[3]) });
    else if (m[4] !== undefined) out.push({ t: 'del', c: parseInline(m[4]) });
    else if (m[5] !== undefined) out.push({ t: 'em', c: parseInline(m[5]) });
    else if (m[6] !== undefined) {
      // Only web and mail links: a javascript: (or any other) scheme stays plain text.
      if (SAFE_HREF.test(m[7])) out.push({ t: 'link', href: m[7], c: parseInline(m[6]) });
      else if (VIEWABLE_PATH.test(m[7])) out.push({ t: 'file', path: m[7], c: parseInline(m[6]) });
      else out.push({ t: 'text', v: m[0] });
    } else if (m[8] !== undefined) out.push({ t: 'link', href: m[8], c: [{ t: 'text', v: m[8] }] });
    else out.push({ t: 'file', path: m[9], c: [{ t: 'text', v: m[9] }] });
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push({ t: 'text', v: text.slice(at) });
  return out;
}

const FENCE = /^\s*(```+|~~~+)\s*([\w+-]*)/;

/** A ```mermaid fence: drawn as a diagram rather than shown as code. */
export function isMermaid(b: Block): boolean {
  return b.t === 'code' && b.lang.toLowerCase() === 'mermaid';
}
const HEADING = /^(#{1,6})\s+(.*?)\s*#*\s*$/;
const HR = /^\s*([-*_])(\s*\1){2,}\s*$/;
const LIST = /^(\s*)([-*+]|(\d+)[.)])\s+(.*)$/;
const TABLE_SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

function cells(line: string): Inline[][] {
  return line
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((c) => parseInline(c.trim()));
}

/** Markdown text as blocks. */
export function parseMarkdown(text: string): Block[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const out: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const fence = FENCE.exec(line);
    if (fence) {
      const body: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trimStart().startsWith(fence[1])) body.push(lines[i++]);
      i++; // the closing fence (or the end)
      out.push({ t: 'code', lang: fence[2], v: body.join('\n') });
      continue;
    }
    if (!line.trim()) {
      i++;
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading) {
      out.push({ t: 'h', level: heading[1].length, c: parseInline(heading[2]) });
      i++;
      continue;
    }
    if (HR.test(line)) {
      out.push({ t: 'hr' });
      i++;
      continue;
    }
    if (line.trimStart().startsWith('>')) {
      const quoted: string[] = [];
      while (i < lines.length && lines[i].trimStart().startsWith('>')) {
        quoted.push(lines[i++].trimStart().replace(/^>\s?/, ''));
      }
      out.push({ t: 'quote', c: parseMarkdown(quoted.join('\n')) });
      continue;
    }
    if (line.includes('|') && i + 1 < lines.length && TABLE_SEP.test(lines[i + 1])) {
      const head = cells(line);
      const rows: Inline[][][] = [];
      i += 2;
      while (i < lines.length && lines[i].includes('|') && lines[i].trim())
        rows.push(cells(lines[i++]));
      out.push({ t: 'table', head, rows });
      continue;
    }
    if (LIST.test(line)) {
      const items: ListItem[] = [];
      const base = LIST.exec(line)![1].length;
      while (i < lines.length) {
        const m = LIST.exec(lines[i]);
        if (m) {
          const depth = Math.max(0, Math.floor((m[1].length - base) / 2));
          // A top-level item of the other kind (bullets vs numbers) starts a new list.
          if (depth === 0 && items.length > 0 && items[0].ordered !== !!m[3]) break;
          items.push({ depth, ordered: !!m[3], n: m[3] ? Number(m[3]) : 0, c: parseInline(m[4]) });
          i++;
        } else if (
          lines[i].trim() &&
          /^\s{2,}/.test(lines[i]) &&
          !FENCE.test(lines[i]) &&
          items.length
        ) {
          // An indented continuation joins the item above.
          items[items.length - 1].c.push({ t: 'text', v: ' ' }, ...parseInline(lines[i].trim()));
          i++;
        } else break;
      }
      out.push({ t: 'list', items });
      continue;
    }
    const para: Inline[][] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !FENCE.test(lines[i]) &&
      !HEADING.test(lines[i]) &&
      !LIST.test(lines[i]) &&
      !lines[i].trimStart().startsWith('>')
    ) {
      para.push(parseInline(lines[i++].trim()));
    }
    out.push({ t: 'p', lines: para });
  }
  return out;
}
