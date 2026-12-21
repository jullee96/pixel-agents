import { useEffect, useState, useSyncExternalStore } from 'react';

import { TERMINAL_SIDEBAR_WIDTH_PX } from '../constants.js';
import { transport } from '../transport/index.js';
import { closeDoc, docView, openDoc, showDoc, subscribeDoc, toggleDoc } from './docView.js';
import { FileViewer } from './FileViewer.js';
import { LibraryExplorer } from './LibraryExplorer.js';
import { Button } from './ui/Button.js';
import { PixelIcon } from './ui/PixelIcon.js';

const fileName = (path: string) => path.slice(path.lastIndexOf('/') + 1);

/** Rail button: hides or shows the dock; there while a document or the library is open. */
export function DocToggleButton() {
  const doc = useSyncExternalStore(subscribeDoc, docView);
  if (!doc.paths.length && !doc.explorer) return null;
  const count = doc.paths.length > 1 ? ` (${doc.paths.length})` : '';
  const title = (doc.open ? '문서 숨기기' : '문서 보기') + count;
  return (
    <Button
      size="icon"
      variant={doc.open ? 'active' : 'default'}
      onClick={toggleDoc}
      aria-pressed={doc.open}
      className="ctl-btn mt-4"
      title={title}
      aria-label={title}
    >
      <PixelIcon name="doc" />
    </Button>
  );
}

/**
 * Share: asks the agent in the chat to run the share-doc skill (~/.claude/skills/share-doc),
 * which turns the document into an artifact and shelves it in the artifact library. Only an
 * agent session can make artifacts (headless `claude -p` has no Artifact tool), so the button
 * sends a chat line rather than calling the server.
 */
function ShareButton({ path, agentId }: { path: string; agentId: number | null }) {
  const [sent, setSent] = useState<string | null>(null);
  useEffect(() => {
    if (!sent) return;
    const t = setTimeout(() => setSent(null), 4000);
    return () => clearTimeout(t);
  }, [sent]);
  const done = sent === path;
  const title =
    agentId === null
      ? '대화창에서 에이전트를 열어 두면 공유할 수 있어요'
      : '이 문서를 아티팩트로 만들어 서가의 "팀에 공유한 것" 칸에 꽂아 달라고 대화 중인 에이전트에게 부탁해요';
  return (
    <button
      type="button"
      className="dd-share"
      disabled={agentId === null || done}
      title={title}
      onClick={() => {
        if (agentId === null) return;
        transport.send({ type: 'sendChat', agentId, text: `/share-doc ${path}` });
        setSent(path);
      }}
    >
      {done ? '공유 요청을 보냈어요' : '공유하기'}
    </button>
  );
}

/**
 * The documents over the office area, between the control rail and the agent cards (which
 * stay visible), with the library explorer at the left when the library was tapped. Two or
 * more documents get editor-style tabs. Every open document stays mounted, so a tab or the
 * whole dock comes back where it was left.
 */
export function DocDock({ shareTo }: { shareTo: number | null }) {
  const doc = useSyncExternalStore(subscribeDoc, docView);
  if (!doc.paths.length && !doc.explorer) return null;
  return (
    <div
      // vsc: the chat's palette and Markdown styles, so the document reads as it does there.
      className="vsc doc-dock"
      style={{ right: TERMINAL_SIDEBAR_WIDTH_PX }}
      hidden={!doc.open}
      onClick={(e) => {
        // A file path inside a document opens in a tab of its own.
        const link = (e.target as Element).closest<HTMLElement>('[data-open-path]');
        if (!link?.dataset.openPath) return;
        e.preventDefault();
        openDoc(link.dataset.openPath);
      }}
    >
      {doc.explorer && <LibraryExplorer active={doc.active} />}
      <div className="dd-editor">
        {doc.paths.length > 1 && (
          <div className="dd-tabs" role="tablist">
            {doc.paths.map((p) => (
              <div key={p} className={`dd-tab ${p === doc.active ? 'dd-tab-on' : ''}`}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={p === doc.active}
                  className="dd-tab-name"
                  title={p}
                  onClick={() => showDoc(p)}
                  onAuxClick={(e) => e.button === 1 && closeDoc(p)}
                >
                  {fileName(p)}
                </button>
                <button
                  type="button"
                  className="dd-tab-x"
                  title="닫기"
                  aria-label={`${fileName(p)} 닫기`}
                  onClick={() => closeDoc(p)}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}
        {doc.paths.map((p) => (
          <div key={p} className="dd-page" hidden={p !== doc.active}>
            <FileViewer
              path={p}
              onClose={() => closeDoc(p)}
              onHide={toggleDoc}
              tabsEnd={<ShareButton path={p} agentId={shareTo} />}
            />
          </div>
        ))}
        {!doc.paths.length && (
          <p className="dd-empty">왼쪽 도서관에서 문서를 고르면 여기 열려요.</p>
        )}
      </div>
    </div>
  );
}
