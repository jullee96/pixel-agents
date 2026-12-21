/**
 * The document docked over the office (fork feature): the desktop chat opens a file here,
 * the office area shows it, and the rail button hides or shows it again.
 */
export interface DocView {
  path: string | null;
  open: boolean;
}

let view: DocView = { path: null, open: false };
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

export const openDoc = (path: string): void => set({ path, open: true });
export const closeDoc = (): void => set({ path: null, open: false });

export function toggleDoc(): void {
  if (view.path) set({ ...view, open: !view.open });
}
