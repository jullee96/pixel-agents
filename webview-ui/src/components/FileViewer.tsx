import './chatViewer.css';

import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';

import { Markdown } from './Markdown.js';
import { ViewerDialog } from './ViewerDialog.js';

/** What the server's refusals mean (server/src/viewableFile.ts). */
const REFUSED: Record<number, string> = {
  400: '절대 경로가 아니에요.',
  403: '이 파일은 열 수 없어요. 홈 폴더 밖이거나, 비공개 폴더이거나, Markdown·HTML 파일이 아니에요.',
  404: '파일이 없어요.',
  413: '2MB보다 큰 파일은 열지 않아요.',
};

/** Posted by a previewed page on Escape: a key pressed in the frame never reaches the office. */
const CLOSE_MESSAGE = 'pixel-agents:close-viewer';
const ESCAPE_BRIDGE = `<script>addEventListener('keydown',function(e){if(e.key==='Escape')parent.postMessage('${CLOSE_MESSAGE}','*')})</script>`;

/** A file's text from the office server (the token rides along, like the office's). */
async function readFile(path: string): Promise<{ text?: string; error?: string }> {
  const token = new URLSearchParams(location.search).get('token') ?? '';
  try {
    const res = await fetch(
      `/api/chat/file?token=${encodeURIComponent(token)}&path=${encodeURIComponent(path)}`,
    );
    if (res.ok) return { text: await res.text() };
    return { error: REFUSED[res.status] ?? `열지 못했어요 (${res.status}).` };
  } catch {
    return { error: '서버에 연결하지 못했어요.' };
  }
}

function MaximizeIcon({ on }: { on: boolean }) {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden>
      {on ? (
        <path d="M5.5 2.5h8v8M2.5 5.5h8v8h-8z" />
      ) : (
        <rect x="2.5" y="2.5" width="11" height="11" />
      )}
    </svg>
  );
}

/**
 * A Markdown or HTML file an agent named in the chat, VS Code-style (fork feature): its name
 * and path, a preview and the source on tabs, full screen on a toggle. Markdown renders as
 * the chat does (diagrams too); HTML runs in a sandboxed frame (scripts yes, the office's
 * origin no), so its buttons work but it can't reach the office. With `onHide` it is docked
 * over the office (DocDock.tsx) instead of a dialog: Escape and the hide button tuck it away.
 */
export function FileViewer({
  path,
  onClose,
  onHide,
  tabsEnd,
}: {
  path: string;
  onClose: () => void;
  onHide?: () => void;
  /** Shown at the right end of the preview/source tab row (the dock's share button). */
  tabsEnd?: ReactNode;
}) {
  const [file, setFile] = useState<{ text?: string; error?: string } | null>(null);
  const [tab, setTab] = useState<'preview' | 'source'>('preview');
  const [max, setMax] = useState(false);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const name = path.slice(path.lastIndexOf('/') + 1);
  const html = /\.html?$/i.test(path);

  useEffect(() => {
    let live = true;
    void readFile(path).then((f) => live && setFile(f));
    return () => {
      live = false;
    };
  }, [path]);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.source === frameRef.current?.contentWindow && e.data === CLOSE_MESSAGE) {
        (onHide ?? onClose)();
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [onClose, onHide]);

  let body;
  if (!file) body = <p className="fv-note">불러오는 중…</p>;
  else if (file.error !== undefined) body = <p className="fv-note fv-error">{file.error}</p>;
  else if (tab === 'source') body = <pre className="fv-source">{file.text}</pre>;
  else if (html) {
    body = (
      <iframe
        ref={frameRef}
        className="fv-frame"
        title={name}
        sandbox="allow-scripts"
        referrerPolicy="no-referrer"
        srcDoc={(file.text ?? '') + ESCAPE_BRIDGE}
      />
    );
  } else {
    body = (
      <div className="fv-md">
        <Markdown text={file.text ?? ''} />
      </div>
    );
  }

  const content = (
    <>
      <div className="fv-title">
        <span className="fv-name">{name}</span>
        <span className="fv-path" title={path}>
          {path}
        </span>
        {onHide ? (
          <button
            type="button"
            className="fv-icon"
            title="숨기기 (Esc) · 왼쪽 문서 아이콘으로 다시 열어요"
            aria-label="숨기기"
            onClick={onHide}
          >
            –
          </button>
        ) : (
          <button
            type="button"
            className="fv-icon"
            title={max ? '원래 크기로' : '전체 화면'}
            aria-label={max ? '원래 크기로' : '전체 화면'}
            onClick={() => setMax((m) => !m)}
          >
            <MaximizeIcon on={max} />
          </button>
        )}
        <button
          type="button"
          className="fv-icon"
          title={onHide ? '닫기' : '닫기 (Esc)'}
          aria-label="닫기"
          onClick={onClose}
        >
          ×
        </button>
      </div>
      <div className="fv-tabs" role="tablist">
        {(['preview', 'source'] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            className={`fv-tab ${tab === t ? 'fv-tab-on' : ''}`}
            onClick={() => setTab(t)}
          >
            {t === 'preview' ? '미리보기' : '원본'}
          </button>
        ))}
        {tabsEnd && <span className="fv-tabs-end">{tabsEnd}</span>}
      </div>
      <div className="fv-body">{body}</div>
    </>
  );

  if (onHide) {
    return (
      <section
        className="fv fv-docked"
        aria-label={name}
        tabIndex={-1}
        onKeyDown={(e) => {
          if (e.key !== 'Escape') return;
          e.stopPropagation();
          onHide();
        }}
      >
        {content}
      </section>
    );
  }
  return (
    <ViewerDialog className={`fv ${max ? 'fv-max' : ''}`} label={name} onClose={onClose}>
      {content}
    </ViewerDialog>
  );
}
