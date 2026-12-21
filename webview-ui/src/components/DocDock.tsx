import { useSyncExternalStore } from 'react';

import { TERMINAL_SIDEBAR_WIDTH_PX } from '../constants.js';
import { closeDoc, docView, openDoc, showDoc, subscribeDoc, toggleDoc } from './docView.js';
import { FileViewer } from './FileViewer.js';
import { Button } from './ui/Button.js';
import { PixelIcon } from './ui/PixelIcon.js';

const fileName = (path: string) => path.slice(path.lastIndexOf('/') + 1);

/** Rail button: hides or shows the docked documents; there only while one is open. */
export function DocToggleButton() {
  const doc = useSyncExternalStore(subscribeDoc, docView);
  if (!doc.paths.length) return null;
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
 * The documents over the office area, between the control rail and the agent cards (which
 * stay visible). Two or more get editor-style tabs. Every open document stays mounted, so a
 * tab or the whole dock comes back where it was left.
 */
export function DocDock() {
  const doc = useSyncExternalStore(subscribeDoc, docView);
  if (!doc.paths.length) return null;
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
          <FileViewer path={p} onClose={() => closeDoc(p)} onHide={toggleDoc} />
        </div>
      ))}
    </div>
  );
}
