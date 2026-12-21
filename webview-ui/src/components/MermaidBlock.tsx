import './chatViewer.css';

import type { Mermaid } from 'mermaid';
import { useEffect, useState } from 'react';

import { ViewerDialog } from './ViewerDialog.js';

/** The chat's own face (index.css .vsc), so mermaid measures labels in the font they show in. */
const CHAT_FONT = "'Pretendard', -apple-system, 'Segoe UI', 'Ubuntu', sans-serif";

let loading: Promise<Mermaid> | null = null;

/** Mermaid, loaded with the first diagram (its own chunks: the office's bundle stays as it
 *  was). Drawn here, from the bundled library: nothing is fetched. */
function loadMermaid(): Promise<Mermaid> {
  loading ??= import('mermaid').then(({ default: mermaid }) => {
    mermaid.initialize({
      startOnLoad: false,
      theme: 'dark',
      // Sanitized SVG, no click handlers or scripts from the diagram text.
      securityLevel: 'strict',
      // A broken diagram throws, instead of leaving mermaid's error picture in the page.
      suppressErrorRendering: true,
      fontFamily: CHAT_FONT,
    });
    return mermaid;
  });
  return loading;
}

/** Every render needs its own element id (mermaid removes an element with the same id). */
let seq = 0;

/** An error's first line, short enough for a note under the code. */
function shortError(e: unknown): string {
  const text = e instanceof Error ? e.message : String(e);
  const line = text.split('\n').find((l) => l.trim()) ?? '';
  return line.length > 140 ? `${line.slice(0, 140)}…` : line;
}

/** A ```mermaid fence, drawn (fork feature): its source on a toggle, bigger on a click. Until
 *  it is drawn, and when it can't be, the code shows as any other code block. */
export function MermaidBlock({ code }: { code: string }) {
  const [drawn, setDrawn] = useState<{ code: string; svg?: string; error?: string } | null>(null);
  const [source, setSource] = useState(false);
  const [big, setBig] = useState(false);

  useEffect(() => {
    let live = true;
    loadMermaid()
      .then((mermaid) => mermaid.render(`mmd-${++seq}`, code))
      .then(
        ({ svg }) => live && setDrawn({ code, svg }),
        (e: unknown) => live && setDrawn({ code, error: shortError(e) || '알 수 없는 오류' }),
      );
    return () => {
      live = false;
    };
  }, [code]);

  // A result for older text (the message grew) is not shown.
  const now = drawn?.code === code ? drawn : null;
  const svg = now?.svg;
  return (
    <div className="mmd">
      {svg && (
        <div className="mmd-bar">
          <button type="button" className="vsc-act" onClick={() => setSource((s) => !s)}>
            {source ? '다이어그램 보기' : '원본 보기'}
          </button>
        </div>
      )}
      {svg && !source ? (
        <button
          type="button"
          className="mmd-svg"
          title="크게 보기"
          onClick={() => setBig(true)}
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      ) : (
        <pre className="md-pre">
          <code>{code}</code>
        </pre>
      )}
      {now?.error && <div className="mmd-err">다이어그램을 그리지 못했어요: {now.error}</div>}
      {big && svg && (
        <ViewerDialog className="mmd-big" label="다이어그램" onClose={() => setBig(false)}>
          <div className="mmd-big-svg" onClick={() => setBig(false)}>
            <div className="mmd-big-fit" dangerouslySetInnerHTML={{ __html: svg }} />
          </div>
          <button
            type="button"
            className="fv-icon mmd-big-close"
            aria-label="닫기"
            title="닫기 (Esc)"
            onClick={() => setBig(false)}
          >
            ×
          </button>
        </ViewerDialog>
      )}
    </div>
  );
}
