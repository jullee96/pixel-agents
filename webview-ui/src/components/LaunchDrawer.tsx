import type { ReactNode } from 'react';
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';

import type { LaunchProviderId } from '../../../core/src/messages.js';
import { LAUNCH_DRAWER_PENCIL_GAP_PX } from '../constants.js';
import type { Directory } from '../hooks/useExtensionMessages.js';
import { useLongPress } from '../hooks/useLongPress.js';
import { getLaunchProvider, setLaunchProvider } from '../launchProvider.js';
import { orgRoleNames, orgState, subscribeOrg } from '../org/orgStore.js';
import { isBrowserRuntime } from '../runtime.js';
import { DirectoryCharacterStrip } from './DirectoryCharacterStrip.js';
import { useModelChoices } from './modelNames.js';
import { Dropdown, DropdownItem } from './ui/Dropdown.js';
import { PixelIcon } from './ui/PixelIcon.js';

interface LaunchDrawerProps {
  isOpen: boolean;
  directories: Directory[];
  /** Launch into the tapped Directory: as `palette` (the roster pick, or one
   *  of the row's mug shots pressed), else as the Directory's defaults (in
   *  its order) decide. The surface owns the send, because what else a launch
   *  does differs per surface (mobile also slides to the new terminal). */
  onSelect: (directory: Directory, palette?: number, extras?: LaunchExtras) => void;
  /** Open the Directory modal empty (the pinned `+ Directory` row). */
  onAddDirectory: () => void;
  /** Open the Directory modal pre-filled with this entry (user-defined rows). */
  onEditDirectory: (directory: Directory) => void;
  /** The character picked from the roster, when the drawer is asking where
   *  to launch it: its heading is pinned above `+ Directory`, and rows show
   *  only their names (the launch already has its character). */
  pick?: RosterPick;
  className?: string;
}

/** A roster pick waiting for its Directory (useRosterLaunch). */
export interface RosterPick {
  palette: number;
  heading: ReactNode;
}

/** Fork: the role and model a roster pick launches with ('' = none, the CLI's default). */
export interface LaunchExtras {
  role: string;
  model: string;
}

/**
 * The launch button's drawer: one row per Directory an agent can be launched
 * into, with `+ Directory` pinned above them behind a separator. Opened by a
 * plain press of the launch button (and by hover on desktop), and rendered
 * above the button by the shared Dropdown. Every launch goes through a row
 * here — the button itself never launches.
 *
 * Rows arrive already ordered (host rows first, then user rows, each group
 * alphabetical) and already deduped: the union is built host-side, so every
 * office shows the same list in the same order.
 *
 * Only user-defined rows are editable — host-contributed rows (VS Code's
 * workspace folders, standalone's start directory) are the host's to define,
 * so they carry a badge and no edit affordance. The badge is aria-hidden so a
 * row's accessible name stays the bare Directory name.
 *
 * A row is the main button (launch in the Directory's order) and its
 * default characters' mug shots (each launches as that character; the "..."
 * silhouette shows them all; the gaps launch in order, like the main button —
 * DirectoryCharacterStrip). A user row's pencil is not part of the row at
 * all: hovering the row shows it outside the drawer, hanging off its right
 * border level with the row. Where there is no hover it is hidden
 * (`pointer-coarse:`, which follows the device, not the viewport) and a
 * long-press on the row edits instead.
 */
export function LaunchDrawer({
  isOpen,
  directories,
  onSelect,
  onAddDirectory,
  onEditDirectory,
  pick,
  className = '',
}: LaunchDrawerProps) {
  const modelChoices = useModelChoices();
  const drawerRef = useRef<HTMLDivElement>(null);
  // The row whose pencil shows: the pencil hangs outside the drawer's right
  // border, level with the row. Kept until another row (or `+ Directory`) is
  // hovered, a scroll moves the rows, or the drawer closes — not on leaving
  // the row, so the pointer can travel out to the pencil.
  const [pencilRow, setPencilRow] = useState<{ directory: Directory; row: HTMLElement } | null>(
    null,
  );
  const [pencilBox, setPencilBox] = useState<{ top: number; left: number; height: number } | null>(
    null,
  );

  useEffect(() => {
    if (!isOpen) setPencilRow(null);
  }, [isOpen]);

  // Fork: a roster pick's role and model, fresh on every opening.
  const [role, setRole] = useState('');
  const [model, setModel] = useState('');
  // Fork: the organization's team and part names, offered in the role field.
  const org = useSyncExternalStore(subscribeOrg, orgState);
  const roleNames = orgRoleNames(org?.org);
  useEffect(() => {
    if (!isOpen) return;
    setRole('');
    setModel('');
  }, [isOpen]);

  // Where the pencil goes, re-measured whenever its row or the drawer changes
  // size (a row showing every character grows taller, the drawer wider).
  useLayoutEffect(() => {
    const panel = drawerRef.current?.offsetParent;
    if (!pencilRow || !(panel instanceof HTMLElement)) {
      setPencilBox(null);
      return;
    }
    // Positioned against the drawer's panel (the Dropdown box, made relative
    // below): offsets are from its padding box, inside its border.
    const measure = () => {
      const box = panel.getBoundingClientRect();
      const rect = pencilRow.row.getBoundingClientRect();
      setPencilBox({
        top: rect.top - box.top - panel.clientTop,
        // The outer edge of the right border; the gap is the wrapper's padding.
        left: panel.offsetWidth - panel.clientLeft,
        height: rect.height,
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(pencilRow.row);
    observer.observe(panel);
    return () => observer.disconnect();
  }, [pencilRow]);

  const showPencil = (directory: Directory, row: HTMLElement) => {
    setPencilRow(directory.source === 'user' ? { directory, row } : null);
  };
  const pencil = pencilRow && pencilBox ? { directory: pencilRow.directory, ...pencilBox } : null;

  // With a roster pick there are no mug shots: the launch wears the pick.
  const select = (directory: Directory, palette?: number) =>
    pick ? onSelect(directory, pick.palette, { role, model }) : onSelect(directory, palette);

  return (
    // Open even with no Directories: `+ Directory` is always worth showing, and
    // an office with an empty list is exactly where it's needed most.
    // fitViewport: a long list must never push `+ Directory` above the top of
    // the screen, so the drawer is capped at the room above the button and
    // only the rows scroll. w-max: the panel is positioned against the narrow
    // launch button, so without it the rows would be squeezed to fit that.
    <Dropdown isOpen={isOpen} fitViewport className={`relative min-w-128 w-max ${className}`}>
      <div ref={drawerRef} data-testid="launch-drawer" className="flex flex-col min-h-0">
        {pick && (
          <div className="shrink-0 px-12 pt-2 pb-4 text-sm text-text-muted">{pick.heading}</div>
        )}
        {/* Standalone only: VS Code launches Claude Code in its own terminals. */}
        {isBrowserRuntime && <LaunchProviderSwitch />}
        {/* Fork: a roster pick's role (told to the agent as its first message) and Claude
            model; then a Directory row launches. */}
        {pick && (
          <div className="shrink-0 flex flex-col gap-4 px-12 pb-6">
            <input
              type="text"
              value={role}
              maxLength={60}
              aria-label="Role"
              placeholder="e.g. reviewer, researcher"
              onChange={(e) => setRole(e.target.value)}
              list="org-role-names"
              className="text-sm py-2 px-4 bg-bg border-2 border-border rounded-none text-text"
            />
            <datalist id="org-role-names">
              {roleNames.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
            <div role="radiogroup" aria-label="Model" className="flex gap-4">
              {[{ alias: '', label: 'Default' }, ...modelChoices].map(({ alias, label }) => (
                <button
                  key={alias}
                  type="button"
                  role="radio"
                  aria-checked={model === alias}
                  onClick={() => setModel(alias)}
                  className={`flex-1 px-6 py-1 text-xs border-2 rounded-none cursor-pointer whitespace-nowrap ${
                    model === alias
                      ? 'bg-accent border-accent text-white'
                      : 'bg-btn-bg border-border text-text-muted hover:text-text'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}
        {/* DropdownItem hard-resets to border-none, so the separator lives on
            this wrapper. Pinned: it never scrolls away with the rows. */}
        <div
          className="shrink-0 border-b-2 border-border menu-item menu-item-last"
          onMouseEnter={() => setPencilRow(null)}
        >
          <DropdownItem onClick={onAddDirectory} className="text-base text-accent-bright">
            + Directory
          </DropdownItem>
        </div>
        <div
          className="min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain pixel-scrollbar menu-stagger-up"
          onScroll={() => setPencilRow(null)}
        >
          {directories.map((directory) => (
            <DirectoryRow
              key={directory.path}
              directory={directory}
              isPencilRow={pencil?.directory.path === directory.path}
              showCharacters={!pick}
              onSelect={select}
              onEditDirectory={onEditDirectory}
              onHover={showPencil}
            />
          ))}
        </div>
      </div>
      {pencil && (
        // Outside the option list entirely: a tab beside the drawer's right
        // border, level with its row. The gap before it is this transparent
        // wrapper's padding, so the pointer crossing it is still inside the
        // drawer's hover area (the toolbar closes the drawer when the pointer
        // leaves). Mouse only — coarse pointers edit with the row's long-press.
        <div
          style={{
            top: pencil.top,
            left: pencil.left,
            height: pencil.height,
            paddingLeft: LAUNCH_DRAWER_PENCIL_GAP_PX,
          }}
          className="absolute flex pointer-coarse:hidden"
        >
          <button
            onClick={() => onEditDirectory(pencil.directory)}
            aria-label={`Edit ${pencil.directory.name}`}
            title="Edit directory"
            className="flex items-center px-8 bg-bg border-2 border-border rounded-none shadow-pixel cursor-pointer leading-none text-text-muted hover:text-text"
          >
            <PixelIcon name="pencil" />
          </button>
        </div>
      )}
    </Dropdown>
  );
}

const LAUNCH_PROVIDERS: Array<{ id: LaunchProviderId; label: string }> = [
  { id: 'claude', label: 'Claude Code' },
  { id: 'codex', label: 'Codex' },
];

/** Which CLI the rows below launch, remembered per browser (launchProvider.ts). Fork: the
 *  roster above the toolbar shows it too. */
export function LaunchProviderSwitch() {
  const [provider, setProvider] = useState(getLaunchProvider);
  return (
    <div role="radiogroup" aria-label="Agent CLI" className="shrink-0 flex gap-4 px-12 pt-2 pb-6">
      {LAUNCH_PROVIDERS.map(({ id, label }) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={provider === id}
          onClick={() => {
            setLaunchProvider(id);
            setProvider(id);
          }}
          className={`flex-1 px-8 py-1 text-sm border-2 rounded-none cursor-pointer whitespace-nowrap ${
            provider === id
              ? 'bg-accent border-accent text-white'
              : 'bg-btn-bg border-border text-text-muted hover:text-text'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

interface DirectoryRowProps {
  directory: Directory;
  /** This row's pencil is the one showing (keeps the row lit while the
   *  pointer is out on the pencil). */
  isPencilRow: boolean;
  showCharacters: boolean;
  onSelect: (directory: Directory, palette?: number) => void;
  onEditDirectory: (directory: Directory) => void;
  /** Hovered or keyboard-focused: show this row's pencil beside the drawer. */
  onHover: (directory: Directory, row: HTMLElement) => void;
}

function DirectoryRow({
  directory,
  isPencilRow,
  showCharacters,
  onSelect,
  onEditDirectory,
  onHover,
}: DirectoryRowProps) {
  const editable = directory.source === 'user';
  // A long press opens the edit modal (touch only: a mouse gets the pencil).
  const longPress = useLongPress(() => onEditDirectory(directory), editable);

  // A long press that opened the editor must not also launch.
  const launch = (palette?: number) => {
    if (!longPress.consumeClick()) onSelect(directory, palette);
  };
  const hasCharacters = showCharacters && (directory.characters?.length ?? 0) > 0;

  return (
    // The row is one hover surface: its background spans the main button and
    // the mug shots, so they read as one item.
    // select-none + no touch callout keep a long-press from starting iOS text
    // selection; the context menu is Android's long-press, already spoken for.
    <div
      data-testid="directory-row"
      className={`flex items-stretch hover:bg-btn-bg select-none [-webkit-touch-callout:none] ${
        isPencilRow ? 'pointer-fine:bg-btn-bg' : ''
      }`}
      {...longPress.handlers}
      onMouseEnter={(e) => onHover(directory, e.currentTarget)}
      onFocus={(e) => onHover(directory, e.currentTarget)}
      onContextMenu={(e) => {
        if (editable) e.preventDefault();
      }}
    >
      <DropdownItem onClick={() => launch()} className="flex-1 min-w-0 text-base">
        <span className="flex items-center justify-between gap-10">
          <span className="overflow-hidden text-ellipsis" title={directory.path}>
            {directory.name}
          </span>
          {directory.source === 'host' && (
            <span
              aria-hidden="true"
              className="shrink-0 text-2xs text-text-muted border-2 border-border pl-4 pr-2 leading-none"
            >
              host
            </span>
          )}
        </span>
      </DropdownItem>
      {hasCharacters && (
        // Pressed anywhere but on a mug shot (they stop the press), this strip
        // is the main button's: a launch in order. Keyboard users have the
        // main button for that, so it needs no focus of its own.
        <span onClick={() => launch()} className="shrink-0 flex items-center pr-12 cursor-pointer">
          <DirectoryCharacterStrip directory={directory} onPick={(palette) => launch(palette)} />
        </span>
      )}
    </div>
  );
}
