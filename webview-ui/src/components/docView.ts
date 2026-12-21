/**
 * The documents docked over the office (fork feature): the desktop chat opens files here as
 * tabs, the office area shows the active one, and the rail button hides or shows them again.
 */
export interface DocView {
  /** Open documents, in the order they were opened (one tab each). */
  paths: string[];
  active: string | null;
  open: boolean;
  /** The library explorer at the dock's left (a tap on the office's library). */
  explorer: boolean;
}

let view: DocView = { paths: [], active: null, open: false, explorer: false };
const listeners = new Set<() => void>();

function set(next: DocView): void {
  view = next;
  for (const l of listeners) l();
}

export const docView = (): DocView => view;

export function subscribeDoc(l: () => void): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

/** Opens a document in a new tab, or brings its tab forward if it is already open. */
export function openDoc(path: string): void {
  const paths = view.paths.includes(path) ? view.paths : [...view.paths, path];
  set({ ...view, paths, active: path, open: true });
}

export const openLibrary = (): void => set({ ...view, explorer: true, open: true });

export function closeExplorer(): void {
  set({ ...view, explorer: false, open: view.open && view.paths.length > 0 });
}

export const showDoc = (path: string): void => set({ ...view, active: path, open: true });

/** Closes a tab; the one to its right (else left) takes its place. */
export function closeDoc(path: string): void {
  const i = view.paths.indexOf(path);
  if (i < 0) return;
  const paths = view.paths.filter((p) => p !== path);
  const active = view.active === path ? (paths[i] ?? paths[i - 1] ?? null) : view.active;
  set({ ...view, paths, active, open: view.open && (paths.length > 0 || view.explorer) });
}

export function toggleDoc(): void {
  if (view.paths.length || view.explorer) set({ ...view, open: !view.open });
}
