/**
 * The documents docked over the office (fork feature): the desktop chat opens files here as
 * tabs, the office area shows the active one, and the rail button hides or shows them again.
 */
export interface DocView {
  /** Open documents, in the order they were opened (one tab each). */
  paths: string[];
  active: string | null;
  open: boolean;
}

let view: DocView = { paths: [], active: null, open: false };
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
  set({ paths, active: path, open: true });
}

export const showDoc = (path: string): void => set({ ...view, active: path, open: true });

/** Closes a tab; the one to its right (else left) takes its place. */
export function closeDoc(path: string): void {
  const i = view.paths.indexOf(path);
  if (i < 0) return;
  const paths = view.paths.filter((p) => p !== path);
  const active = view.active === path ? (paths[i] ?? paths[i - 1] ?? null) : view.active;
  set({ paths, active, open: view.open && paths.length > 0 });
}

export function toggleDoc(): void {
  if (view.paths.length) set({ ...view, open: !view.open });
}
