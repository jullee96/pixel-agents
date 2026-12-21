import { useSyncExternalStore } from 'react';

import { closeDoc, docView, openDoc, subscribeDoc, toggleDoc } from './docView.js';
import { FileViewer } from './FileViewer.js';
import { Button } from './ui/Button.js';
import { PixelIcon } from './ui/PixelIcon.js';

/** Rail button: hides or shows the docked document; there only once one has been opened. */
export function DocToggleButton() {
  const doc = useSyncExternalStore(subscribeDoc, docView);
  if (!doc.path) return null;
  const title = doc.open ? '문서 숨기기' : '문서 보기';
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

/** The document over the whole office area, right of the rail. Hidden, it keeps its place. */
export function DocDock() {
  const doc = useSyncExternalStore(subscribeDoc, docView);
  if (!doc.path) return null;
  return (
    <div
      // vsc: the chat's palette and Markdown styles, so the document reads as it does there.
      className="vsc doc-dock"
      hidden={!doc.open}
      onClick={(e) => {
        // A file path inside the document opens in its place (the chat did this for the dialog).
        const link = (e.target as Element).closest<HTMLElement>('[data-open-path]');
        if (!link?.dataset.openPath) return;
        e.preventDefault();
        openDoc(link.dataset.openPath);
      }}
    >
      <FileViewer key={doc.path} path={doc.path} onClose={closeDoc} onHide={toggleDoc} />
    </div>
  );
}
