import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';

import type { OfficeState } from '../office/engine/officeState.js';
import { onFloorsPicked, readPicked, showFloors, writePicked } from '../office/floors.js';
import type { Floor, OfficeLayout } from '../office/types.js';
import { TILE_SIZE } from '../office/types.js';
import { orgState, subscribeOrg } from '../org/orgStore.js';
import { Button } from './ui/Button.js';

/** The building in a corner (fork feature): a glass tower turned 45°, a storey per floor
 *  of the layout's `floors` (all the same footprint, so it reads as one building), each
 *  floor's rooms tinted on its slab, the lift core running through, the roof garden on
 *  top, and each agent a dot where it stands (gold at work, blue at rest), gliding as it
 *  moves, between floors too. A click on a floor fits the office to it and shows that
 *  floor alone; 전체 shows them all again. Absent floors, nothing. */

const KX = 2.2; // a tile's step across, turned 45° (2:1)
const KY = 1.1;
const DEPTH = 16; // every floor's depth on the map, in tiles: one footprint for the tower
const STOREY = 30;
const ROOF = 12;
const LABELS = 30;
const TOP = 8;
const TICK_MS = 250;
const CORE = 4; // the lift core, the building's last columns
const FOLDED_KEY = 'pixel-agents.minimapFolded';

/** Folded to its header line, remembered per browser (as the usage card). Mobile folds
 *  by default (it's a small chip there) until the viewer decides for themselves. */
function readFolded(dflt: boolean): boolean {
  try {
    const v = localStorage.getItem(FOLDED_KEY);
    return v === null ? dflt : v === '1';
  } catch {
    return dflt;
  }
}
function writeFolded(folded: boolean): void {
  try {
    localStorage.setItem(FOLDED_KEY, folded ? '1' : '0');
  } catch {
    // private window: it just won't be remembered
  }
}

/** Fork: on a desktop the fold is shared by the minimap and its corner button (folded,
 *  the minimap gives way to BuildingMiniButton under the usage button). */
let desktopFolded: boolean | null = null;
const foldListeners = new Set<() => void>();
function setDesktopFolded(folded: boolean): void {
  desktopFolded = folded;
  writeFolded(folded);
  foldListeners.forEach((l) => l());
}
/** The building's name on its chip: the company from the setup wizard, else 건물. */
function useBuildingName(): string {
  return useSyncExternalStore(subscribeOrg, () => orgState()?.org?.company || '건물');
}
function useDesktopFolded(): boolean {
  return useSyncExternalStore(
    (l) => {
      foldListeners.add(l);
      return () => foldListeners.delete(l);
    },
    () => (desktopFolded ??= readFolded(false)),
  );
}

type Pt = { x: number; y: number };
const pts = (list: Pt[]) => list.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

/** Each named room's box on its floor (columns, and rows within the floor). */
function roomsOf(layout: OfficeLayout, floors: Floor[]) {
  const boxes = new Map<string, { c0: number; c1: number; r0: number; r1: number }>();
  (layout.areaTiles ?? []).forEach((label, i) => {
    if (!label) return;
    const c = i % layout.cols;
    const r = Math.floor(i / layout.cols);
    const b = boxes.get(label);
    if (!b) boxes.set(label, { c0: c, c1: c, r0: r, r1: r });
    else Object.assign(b, { c0: Math.min(b.c0, c), c1: Math.max(b.c1, c), r1: Math.max(b.r1, r) });
  });
  const colors = new Map((layout.areas ?? []).map((a) => [a.label, a.color]));
  return [...boxes].flatMap(([label, b]) => {
    const floor = floors.findIndex((f) => b.r0 >= f.row && b.r0 < f.row + f.rows);
    return floor < 0 ? [] : [{ label, floor, color: colors.get(label), ...b }];
  });
}

export function BuildingMinimap({
  officeState,
  mobile = false,
}: {
  officeState: OfficeState;
  mobile?: boolean;
}) {
  const [, setTick] = useState(0);
  const name = useBuildingName();
  /** The floors shown, by label; empty = all. */
  const [picked, setPicked] = useState<string[]>([]);
  const [mobileFolded, setMobileFolded] = useState(() => readFolded(true));
  const sharedFolded = useDesktopFolded();
  const folded = mobile ? mobileFolded : sharedFolded;
  useEffect(() => {
    const timer = setInterval(() => setTick((n) => n + 1), TICK_MS);
    return () => clearInterval(timer);
  }, []);
  const layout = officeState.getLayout();
  const floors = layout.floors;
  const rooms = useMemo(() => (floors ? roomsOf(layout, floors) : []), [layout, floors]);
  // Once the building's layout is in: the floors shown before the reload.
  const hasFloors = !!floors?.length;
  useEffect(() => {
    if (hasFloors) setPicked(showFloors(officeState, officeState.getLayout(), readPicked()));
  }, [hasFloors, officeState]);
  // Fork: a pick made elsewhere (the phone menu) relabels the chip.
  useEffect(() => onFloorsPicked(setPicked), []);
  if (!floors?.length) return null;
  if (folded && !mobile) return null;

  const W = layout.cols;
  const isRoof = (i: number) => i === 0 && floors[0].rows < 8;
  const heights = floors.map((_, i) => (isRoof(i) ? ROOF : STOREY));
  // Where each floor's slab lies (its storey rises above it, up to the slab of the one above).
  const slab = heights.map((_, i) => TOP + heights.slice(0, i + 1).reduce((a, b) => a + b, 0));
  const ox = LABELS + DEPTH * KX;
  /** A point on floor i's slab (or `lift` px above it): column c, depth d (0..DEPTH). */
  const at = (i: number, c: number, d: number, lift = 0): Pt => ({
    x: ox + (c - d) * KX,
    y: slab[i] - lift + (c + d) * KY,
  });
  const depthOf = (f: Floor, row: number) => ((row - f.row) / f.rows) * DEPTH;
  const floorOf = (worldY: number) => {
    const row = Math.floor(worldY / TILE_SIZE);
    return floors.findIndex((f) => row >= f.row && row < f.row + f.rows);
  };
  const last = floors.length - 1;
  const width = ox + W * KX + 8;
  const height = slab[last] + (W + DEPTH) * KY + 10;
  const show = (labels: string[]) => {
    const shown = showFloors(officeState, layout, labels);
    writePicked(shown);
    setPicked(shown);
  };
  /** A click shows that floor alone; with Ctrl, ⌘ or Shift it adds it to (or takes it
   *  from) the floors shown. */
  const pick = (f: Floor, e: { ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }) => {
    if (!(e.ctrlKey || e.metaKey || e.shiftKey)) return show([f.label]);
    show(picked.includes(f.label) ? picked.filter((l) => l !== f.label) : [...picked, f.label]);
  };
  const dots = [...officeState.characters.values()].filter((ch) => !ch.isSubagent);
  const coreTop = slab[0] - heights[0];

  const toggle = () => {
    if (!mobile) return setDesktopFolded(!folded);
    writeFolded(!folded);
    setMobileFolded(!folded);
  };
  const head = (
    <button type="button" className="bm-head" onClick={toggle} aria-expanded={!folded}>
      <span>
        {name} · {picked.length ? picked.join('+') : '전체'}
      </span>
      <span aria-hidden>{folded ? '▸' : '▾'}</span>
    </button>
  );
  if (folded) {
    return (
      <div className={`building-minimap${mobile ? ' is-mobile' : ''}`} data-no-translate>
        {head}
      </div>
    );
  }

  return (
    <div className={`building-minimap${mobile ? ' is-mobile' : ''}`} data-no-translate>
      {head}
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        aria-label="Building floors"
      >
        {/* The tower's shadow on the ground */}
        <polygon
          className="bm-shadow"
          points={pts(
            [
              at(last, -1, -1),
              at(last, W + 2, -1),
              at(last, W + 2, DEPTH + 2),
              at(last, -1, DEPTH + 2),
            ].map((p) => ({ x: p.x + 3, y: p.y + 4 })),
          )}
        />
        {/* Bottom floor first, so the ones above lie over it */}
        {floors
          .map((f, i) => ({ f, i }))
          .reverse()
          .map(({ f, i }) => {
            const h = heights[i];
            const here = dots.filter((ch) => floorOf(ch.y) === i).length;
            const left = at(i, 0, DEPTH);
            const front = at(i, W, DEPTH);
            const right = at(i, W, 0);
            const back = at(i, 0, 0);
            const up = (p: Pt) => ({ x: p.x, y: p.y - h });
            return (
              <g
                key={f.label}
                className={`bm-floor ${picked.includes(f.label) ? 'bm-on' : ''} ${isRoof(i) ? 'bm-roof' : ''}`}
                onClick={(e) => pick(f, e)}
              >
                <title>{`${f.label} ${f.name ?? ''} · ${here}`}</title>
                {/* The far walls, faint: the glass box seen through */}
                <polygon className="bm-wall-far" points={pts([left, back, up(back), up(left)])} />
                <polygon className="bm-wall-far" points={pts([back, right, up(right), up(back)])} />
                <polygon className="bm-slab" points={pts([back, right, front, left])} />
                {rooms
                  .filter((r) => r.floor === i)
                  .map((r) => (
                    <polygon
                      key={r.label}
                      className="bm-room"
                      style={r.color ? { fill: r.color } : undefined}
                      points={pts([
                        at(i, r.c0, depthOf(f, r.r0)),
                        at(i, r.c1 + 1, depthOf(f, r.r0)),
                        at(i, r.c1 + 1, depthOf(f, r.r1 + 1)),
                        at(i, r.c0, depthOf(f, r.r1 + 1)),
                      ])}
                    />
                  ))}
                {/* The near walls: glass, the floor's mullions on them */}
                <polygon className="bm-wall" points={pts([left, front, up(front), up(left)])} />
                <polygon
                  className="bm-wall bm-wall-side"
                  points={pts([front, right, up(right), up(front)])}
                />
                {!isRoof(i) &&
                  [0.2, 0.4, 0.6, 0.8].map((t) => {
                    const a = at(i, W * t, DEPTH);
                    const b = at(i, W, DEPTH * (1 - t));
                    return (
                      <g key={t} className="bm-mullion">
                        <line x1={a.x} y1={a.y} x2={a.x} y2={a.y - h} />
                        <line x1={b.x} y1={b.y} x2={b.x} y2={b.y - h} />
                      </g>
                    );
                  })}
                <text x={4} y={left.y + 6} className="bm-label">
                  {f.label}
                  {here > 0 && <tspan className="bm-count">{` ${here}`}</tspan>}
                </text>
              </g>
            );
          })}
        {/* The roof's parapet line, and the lift core running through every floor */}
        <polygon
          className="bm-core"
          points={pts([
            at(last, W - CORE, DEPTH * 0.3),
            at(last, W, DEPTH * 0.3),
            { ...at(last, W, DEPTH * 0.3), y: at(0, W, DEPTH * 0.3).y - (slab[0] - coreTop) },
            {
              ...at(last, W - CORE, DEPTH * 0.3),
              y: at(0, W - CORE, DEPTH * 0.3).y - (slab[0] - coreTop),
            },
          ])}
        />
        <polygon
          className="bm-core bm-core-side"
          points={pts([
            at(last, W, DEPTH * 0.3),
            at(last, W, 0),
            { ...at(last, W, 0), y: at(0, W, 0).y - (slab[0] - coreTop) },
            { ...at(last, W, DEPTH * 0.3), y: at(0, W, DEPTH * 0.3).y - (slab[0] - coreTop) },
          ])}
        />
        {dots.map((ch) => {
          const i = floorOf(ch.y);
          if (i < 0) return null;
          const p = at(i, ch.x / TILE_SIZE, depthOf(floors[i], ch.y / TILE_SIZE), 2);
          return (
            <circle
              key={ch.id}
              r={2.4}
              className={`bm-agent ${ch.isActive ? 'bm-busy' : ''}`}
              style={{ transform: `translate(${p.x}px, ${p.y}px)` }}
            />
          );
        })}
      </svg>
      <button
        type="button"
        className={`bm-all ${picked.length === 0 ? 'bm-on' : ''}`}
        onClick={() => show([])}
      >
        전체
      </button>
      <span className="bm-hint">Ctrl+클릭: 여러 층</span>
    </div>
  );
}

/**
 * Fork (desktop): the building's toggle, as a button in the corner column under the usage
 * button: a tiny tower (roof garden over storeys); the floors shown on hover; a click
 * folds or unfolds the minimap. It stays while the minimap is open, pressed.
 */
export function BuildingMiniButton({ officeState }: { officeState: OfficeState }) {
  const folded = useDesktopFolded();
  const name = useBuildingName();
  if (!officeState.getLayout().floors?.length) return null;
  const shown = readPicked();
  const title = `${name} · ${shown.length ? shown.join('+') : '전체'} (누르면 ${folded ? '펼쳐요' : '접어요'})`;
  return (
    <Button
      size="icon"
      variant={folded ? 'default' : 'active'}
      onClick={() => setDesktopFolded(!folded)}
      aria-pressed={!folded}
      aria-expanded={!folded}
      className="ctl-btn mt-4"
      title={title}
      aria-label={title}
      data-no-translate
    >
      <span className="bm-mini" aria-hidden>
        <span />
        <span />
        <span />
      </span>
    </Button>
  );
}
