import { Fragment, type ReactNode } from 'react';

import {
  type Block,
  type Inline,
  isMermaid,
  type ListItem,
  parseMarkdown,
} from './markdownParse.js';
import { MermaidBlock } from './MermaidBlock.js';

function inline(nodes: Inline[]): ReactNode {
  return nodes.map((n, i) => {
    switch (n.t) {
      case 'text':
        return <Fragment key={i}>{n.v}</Fragment>;
      case 'code':
        return (
          <code key={i} className="md-code">
            {n.v}
          </code>
        );
      case 'strong':
        return (
          <strong key={i} className="font-bold text-text">
            {inline(n.c)}
          </strong>
        );
      case 'em':
        return <em key={i}>{inline(n.c)}</em>;
      case 'del':
        return <del key={i}>{inline(n.c)}</del>;
      case 'link':
        return (
          <a key={i} href={n.href} target="_blank" rel="noreferrer noopener" className="md-link">
            {inline(n.c)}
          </a>
        );
      case 'file':
        // Opened by the chat window (a click it catches by data-open-path: FileViewer.tsx).
        return (
          <a key={i} href="#" className="md-file" data-open-path={n.path} title={n.path}>
            {inline(n.c)}
          </a>
        );
    }
  });
}

/** A flat list with depths as nested <ul>/<ol>. */
function list(items: ListItem[], depth = 0): ReactNode {
  const groups: ReactNode[] = [];
  let i = 0;
  while (i < items.length) {
    const item = items[i];
    const children: ListItem[] = [];
    let j = i + 1;
    while (j < items.length && items[j].depth > depth) children.push(items[j++]);
    groups.push(
      <li key={i} value={item.ordered ? item.n : undefined}>
        {inline(item.c)}
        {children.length > 0 && list(children, depth + 1)}
      </li>,
    );
    i = j;
  }
  const ordered = items[0]?.ordered;
  return ordered ? <ol className="md-ol">{groups}</ol> : <ul className="md-ul">{groups}</ul>;
}

function block(b: Block, key: number): ReactNode {
  switch (b.t) {
    case 'h':
      return (
        <div key={key} className={`md-h md-h${Math.min(b.level, 3)}`}>
          {inline(b.c)}
        </div>
      );
    case 'p':
      return (
        <p key={key} className="md-p">
          {b.lines.map((l, i) => (
            <Fragment key={i}>
              {i > 0 && <br />}
              {inline(l)}
            </Fragment>
          ))}
        </p>
      );
    case 'code':
      if (isMermaid(b)) return <MermaidBlock key={key} code={b.v} />;
      return (
        <pre key={key} className="md-pre">
          <code>{b.v}</code>
        </pre>
      );
    case 'quote':
      return (
        <blockquote key={key} className="md-quote">
          {b.c.map(block)}
        </blockquote>
      );
    case 'list':
      return <Fragment key={key}>{list(b.items)}</Fragment>;
    case 'table':
      return (
        <div key={key} className="md-table-wrap">
          <table className="md-table">
            <thead>
              <tr>
                {b.head.map((c, i) => (
                  <th key={i}>{inline(c)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {b.rows.map((r, ri) => (
                <tr key={ri}>
                  {r.map((c, i) => (
                    <td key={i}>{inline(c)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case 'hr':
      return <hr key={key} className="md-hr" />;
  }
}

/** Markdown text, rendered (fork feature: the chat window's agent messages). */
export function Markdown({ text }: { text: string }) {
  return <div className="md">{parseMarkdown(text).map(block)}</div>;
}
