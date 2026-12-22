import { useEffect, useState } from 'react';

import { ARTIFACT_LIBRARY_URL, LIBRARY_FOLDERS } from '../constants.js';
import { closeExplorer, openDoc } from './docView.js';

type Listing = { dirs: string[]; files: string[] } | { error: string };

/** One folder level from the office server (the token rides along, like the office's). */
async function listDir(path: string): Promise<Listing> {
  const token = new URLSearchParams(location.search).get('token') ?? '';
  try {
    const res = await fetch(
      `/api/chat/dir?token=${encodeURIComponent(token)}&path=${encodeURIComponent(path)}`,
    );
    if (res.ok) return (await res.json()) as Listing;
    return { error: res.status === 404 ? '폴더가 없어요.' : '열 수 없는 폴더예요.' };
  } catch {
    return { error: '서버에 연결하지 못했어요.' };
  }
}

const indent = (depth: number) => ({ paddingLeft: 10 + depth * 12 });

/** A folder row; opened, its sub-folders and documents, loaded on first open. */
function Folder({
  name,
  path,
  depth,
  active,
  startOpen = false,
}: {
  name: string;
  path: string;
  depth: number;
  active: string | null;
  startOpen?: boolean;
}) {
  const [open, setOpen] = useState(startOpen);
  const [list, setList] = useState<Listing | null>(null);
  useEffect(() => {
    if (!open || list) return;
    let live = true;
    void listDir(path).then((l) => live && setList(l));
    return () => {
      live = false;
    };
  }, [open, list, path]);

  let children = null;
  if (open) {
    if (!list)
      children = (
        <div className="lx-note" style={indent(depth + 1)}>
          불러오는 중…
        </div>
      );
    else if ('error' in list) {
      children = (
        <div className="lx-note lx-error" style={indent(depth + 1)}>
          {list.error}
        </div>
      );
    } else if (!list.dirs.length && !list.files.length) {
      children = (
        <div className="lx-note" style={indent(depth + 1)}>
          문서가 없어요.
        </div>
      );
    } else {
      children = (
        <>
          {list.dirs.map((d) => (
            <Folder key={d} name={d} path={`${path}/${d}`} depth={depth + 1} active={active} />
          ))}
          {list.files.map((f) => {
            const file = `${path}/${f}`;
            return (
              <button
                key={f}
                type="button"
                className={`lx-row ${file === active ? 'lx-on' : ''}`}
                // Past a folder's ▸, so file names line up with sibling folder names.
                style={{ paddingLeft: indent(depth + 1).paddingLeft + 16 }}
                title={file}
                onClick={() => openDoc(file)}
              >
                {f}
              </button>
            );
          })}
        </>
      );
    }
  }
  return (
    <>
      <button
        type="button"
        className="lx-row lx-dir"
        style={indent(depth)}
        title={path}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="lx-chev" aria-hidden>
          {open ? '▾' : '▸'}
        </span>
        {name}
      </button>
      {children}
    </>
  );
}

/**
 * The library (fork feature): a VS Code-style explorer at the document dock's left, opened by
 * a tap on the office's library. The artifact shelf as a link, then the site's folders as
 * trees; a document opens in a dock tab. ↻ reloads the trees (agents keep writing files).
 */
export function LibraryExplorer({ active }: { active: string | null }) {
  const [generation, setGeneration] = useState(0);
  return (
    <aside className="lx" aria-label="도서관">
      <div className="lx-head">
        <span className="lx-title">도서관</span>
        <button
          type="button"
          className="fv-icon"
          title="새로고침"
          aria-label="새로고침"
          onClick={() => setGeneration((g) => g + 1)}
        >
          ↻
        </button>
        <button
          type="button"
          className="fv-icon"
          title="도서관 닫기"
          aria-label="도서관 닫기"
          onClick={closeExplorer}
        >
          ×
        </button>
      </div>
      <div className="lx-body" key={generation}>
        {/* As wide as its longest name, so long names scroll sideways instead of being cut. */}
        <div className="lx-tree">
          {ARTIFACT_LIBRARY_URL && (
            <a
              className="lx-row lx-link"
              href={ARTIFACT_LIBRARY_URL}
              target="_blank"
              rel="noreferrer"
            >
              아티팩트 서가 ↗
            </a>
          )}
          <div className="lx-section">폴더</div>
          {LIBRARY_FOLDERS.map((f, i) => (
            <Folder
              key={f.path}
              name={f.name}
              path={f.path.replace(/\/+$/, '')}
              depth={0}
              active={active}
              startOpen={i === 0}
            />
          ))}
        </div>
      </div>
    </aside>
  );
}
