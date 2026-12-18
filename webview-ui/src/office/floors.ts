import type { OfficeState } from './engine/officeState.js';
import type { OfficeLayout } from './types.js';

const PICKED_KEY = 'pixel-agents.minimapFloors';

/** The floors last shown (labels), remembered per browser so a reload keeps them. */
export function readPicked(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(PICKED_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

const pickedListeners = new Set<(labels: string[]) => void>();

/** Fork: told of every pick, so the minimap's chip follows the phone menu's. */
export function onFloorsPicked(listener: (labels: string[]) => void): () => void {
  pickedListeners.add(listener);
  return () => {
    pickedListeners.delete(listener);
  };
}

export function writePicked(labels: string[]): void {
  try {
    localStorage.setItem(PICKED_KEY, JSON.stringify(labels));
  } catch {
    // private window: it just won't be remembered
  }
  for (const l of pickedListeners) l(labels);
}

/** Show these floors alone (none = all): the office fits the rows from the first to the
 *  last of them. Returns the labels of the floors that exist. Shared by the desktop
 *  minimap (BuildingMinimap) and the phone menu's floor picker (MobileMenu). */
export function showFloors(
  officeState: OfficeState,
  layout: OfficeLayout,
  labels: string[],
): string[] {
  const shown = (layout.floors ?? []).filter((f) => labels.includes(f.label));
  if (shown.length === 0) {
    officeState.floorFocus = { row: 0, rows: layout.rows };
    officeState.visibleFloors = null;
  } else {
    const top = Math.min(...shown.map((f) => f.row));
    const end = Math.max(...shown.map((f) => f.row + f.rows));
    officeState.floorFocus = { row: top, rows: end - top };
    officeState.visibleFloors = shown.map((f) => ({ row: f.row, rows: f.rows }));
  }
  return shown.map((f) => f.label);
}
