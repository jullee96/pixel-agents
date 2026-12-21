import { Fragment, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';

import { DailyBoard } from '../../board/DailyBoard.js';
import { dailyBoard } from '../../board/dailyBoardStore.js';
import { Button } from '../../components/ui/Button.js';
import { PixelIcon } from '../../components/ui/PixelIcon.js';
import {
  BUBBLE_FADE_DURATION_SEC,
  BUBBLE_SITTING_OFFSET_PX,
  BUBBLE_VERTICAL_OFFSET_PX,
  CHARACTER_HIT_HEIGHT,
  CHARACTER_SITTING_OFFSET_PX,
  CONTEXT_GAUGE_GAP_PX,
  CONTEXT_GAUGE_HEIGHT_PX,
  CONTEXT_GAUGE_WIDTH_PX,
  OVERLAY_BUBBLE_Z_INDEX,
  OVERLAY_LABEL_SELECTED_Z_INDEX,
  OVERLAY_LABEL_Z_INDEX,
  ROLE_TAG_GAP_PX,
  TEAM_LEAD_COLOR,
  TEAM_ROLE_COLOR,
  TOOL_OVERLAY_GAP_PX,
  TOOL_OVERLAY_VERTICAL_OFFSET,
} from '../../constants.js';
import type { SubagentCharacter } from '../../hooks/useExtensionMessages.js';
import { archivedParts, isOrgPart, orgState, subscribeOrg } from '../../org/orgStore.js';
import { ContextBar } from '../ContextBar.js';
import { contextLeft } from '../contextGauge.js';
import { sittingOffsetPx } from '../engine/characters.js';
import type { OfficeState } from '../engine/officeState.js';
import { partAreaOf } from '../engine/partAreas.js';
import { overlayProjection } from '../projection.js';
import { seatAgent, seatName, seatOwners, seatRoomFor, seatTitle } from '../seatLaunch.js';
import { getCachedSprite } from '../sprites/spriteCache.js';
import { BUBBLE_PERMISSION_SPRITE, BUBBLE_WAITING_SPRITE } from '../sprites/spriteData.js';
import type { OfficeLayout, ToolActivity } from '../types.js';
import { CharacterState, TILE_SIZE, TileType } from '../types.js';
import { PartDeleteConfirm } from './PartDeleteConfirm.js';
import { SeatLauncher } from './SeatLauncher.js';

// Both turn-end states show the green checkmark bubble. A finished turn (Stop)
// shows ONLY the checkmark (the label falls through to its normal idle text);
// going idle waiting on the user (Notification(idle_prompt)) additionally
// surfaces this label. Driven by Character.waitingAwaitingInput.
const WAITING_INPUT_ACTIVITY_TEXT = 'Waiting for input';

interface ToolOverlayProps {
  officeState: OfficeState;
  agents: number[];
  agentTools: Record<number, ToolActivity[]>;
  subagentTools: Record<number, Record<string, ToolActivity[]>>;
  subagentCharacters: SubagentCharacter[];
  containerRef: React.RefObject<HTMLDivElement | null>;
  zoom: number;
  panRef: React.RefObject<{ x: number; y: number }>;
  onCloseAgent: (id: number) => void;
  alwaysShowOverlay: boolean;
  /** Fork: a room tag opens its owner's chat when the owner is in. */
  onOpenChat?: (id: number) => void;
}

/** Derive a short human-readable activity string from tools/status */
function getActivityText(
  agentId: number,
  agentTools: Record<number, ToolActivity[]>,
  isActive: boolean,
  bubbleType: 'permission' | 'waiting' | null,
  waitingAwaitingInput: boolean,
): string {
  if (bubbleType === 'permission') return 'Needs approval';
  // Only the idle case ("Waiting for input") gets a dedicated label. A finished
  // turn (Stop, waitingAwaitingInput=false) falls through so the checkmark alone
  // signals "done", same as the original behavior.
  if (bubbleType === 'waiting' && waitingAwaitingInput) return WAITING_INPUT_ACTIVITY_TEXT;
  if (bubbleType === 'waiting') return 'Done · check the result';

  const tools = agentTools[agentId];
  if (tools && tools.length > 0) {
    // Find the latest non-done tool
    const activeTool = [...tools].reverse().find((t) => !t.done);
    if (activeTool) {
      if (activeTool.permissionWait) return 'Needs approval';
      return activeTool.status;
    }
    // All tools done but agent still active (mid-turn) — keep showing last tool status
    if (isActive) {
      const lastTool = tools[tools.length - 1];
      if (lastTool) return lastTool.status;
    }
  }

  return 'Idle';
}

/** Fork: each part board in the layout and its room (world px: the board's top centre). */
function partBoards(
  layout: OfficeLayout,
): Array<{ label: string; color: string; x: number; y: number }> {
  const { areas, areaTiles, cols, furniture } = layout;
  if (!areas?.length || !areaTiles?.length) return [];
  return furniture.flatMap((f) => {
    if (f.type !== 'PART_BOARD') return [];
    const label = areaTiles[(f.row + 1) * cols + f.col];
    const area = areas.find((a) => a.label === label);
    return area
      ? [{ label: area.label, color: area.color, x: (f.col + 1) * TILE_SIZE, y: f.row * TILE_SIZE }]
      : [];
  });
}

/** Fork: where each named room's sign hangs (world px): centred over the room, on the
 *  wall above it when there is one, else just inside its top edge. */
function roomSigns(
  layout: OfficeLayout,
): Array<{ label: string; color: string; x: number; y: number }> {
  const { areas, areaTiles, cols, tiles } = layout;
  if (!areas?.length || !areaTiles?.length) return [];
  return areas.flatMap((area) => {
    let minC = Infinity;
    let maxC = -Infinity;
    let minR = Infinity;
    areaTiles.forEach((label, i) => {
      if (label !== area.label) return;
      const c = i % cols;
      const r = Math.floor(i / cols);
      minC = Math.min(minC, c);
      maxC = Math.max(maxC, c);
      minR = Math.min(minR, r);
    });
    if (minR === Infinity) return [];
    const midC = Math.floor((minC + maxC) / 2);
    const onWall = tiles[(minR - 1) * cols + midC] === TileType.WALL;
    return [
      {
        label: area.label,
        color: area.color,
        x: ((minC + maxC + 1) / 2) * TILE_SIZE,
        y: onWall ? (minR - 0.55) * TILE_SIZE : minR * TILE_SIZE + 5,
      },
    ];
  });
}

/** A speech-bubble sprite blitted into a DOM canvas. Bubbles live in the DOM
 *  (not the office canvas) so they can stack ABOVE the status label panels —
 *  canvas content can never out-paint the DOM overlay. */
function OverlayBubble({ cached, dpr }: { cached: HTMLCanvasElement; dpr: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = cached.width;
    canvas.height = cached.height;
    canvas.getContext('2d')?.drawImage(cached, 0, 0);
  }, [cached]);
  return (
    <canvas
      ref={canvasRef}
      className="block"
      style={{ width: cached.width / dpr, height: cached.height / dpr }}
    />
  );
}

export function ToolOverlay({
  officeState,
  agents,
  agentTools,
  subagentTools,
  subagentCharacters,
  containerRef,
  zoom,
  panRef,
  onCloseAgent,
  alwaysShowOverlay,
  onOpenChat,
}: ToolOverlayProps) {
  const [, setTick] = useState(0);
  /** Fork: the room tag whose launcher is open (its owner is away). */
  const org = useSyncExternalStore(subscribeOrg, orgState);
  const owners = seatOwners(org?.org);
  const [seatRoom, setSeatRoom] = useState<string | null>(null);
  /** Fork: the part whose delete confirmation is open (its tag was right-clicked). */
  const [partMenu, setPartMenu] = useState<string | null>(null);
  useEffect(() => {
    let rafId = 0;
    const tick = () => {
      setTick((n) => n + 1);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const el = containerRef.current;
  if (!el) return null;
  // dpr is also needed to size the bubble canvases in CSS px (OverlayBubble).
  const dpr = window.devicePixelRatio || 1;
  const project = overlayProjection(
    officeState.getLayout(),
    el.getBoundingClientRect(),
    zoom,
    panRef.current,
    dpr,
  );

  const selectedId = officeState.selectedAgentId;
  const hoveredId = officeState.hoveredAgentId;
  // Hovering a sub-agent swaps its lead's label for its own (they'd overlap).
  const hoveredSubParentId =
    hoveredId !== null
      ? subagentCharacters.find((s) => s.id === hoveredId)?.parentAgentId
      : undefined;

  // All character IDs
  const allIds = [...agents, ...subagentCharacters.map((s) => s.id)];

  // Fork feature: who belongs to whose team, and messages between them.
  const bodyCenter = (charId: number) => {
    const c = officeState.characters.get(charId);
    // Fork: none on a hidden floor, so no team line or message arrow leads off the floor shown.
    if (!c || !officeState.onVisibleFloor(c.y)) return null;
    const sit = sittingOffsetPx(c);
    return {
      x: project.toScreenX(c.x),
      y: project.toScreenY(c.y + sit - CHARACTER_HIT_HEIGHT / 2),
    };
  };
  const teamLines = agents.flatMap((id) => {
    const lead = officeState.characters.get(id)?.leadAgentId;
    const a = bodyCenter(id);
    const b = lead !== undefined ? bodyCenter(lead) : null;
    return a && b ? [{ id, a, b }] : [];
  });
  const messageLines = officeState.messageLinks.flatMap((link, i) => {
    const a = bodyCenter(link.from);
    const b = bodyCenter(link.to);
    return a && b ? [{ key: `${link.from}-${link.to}-${i}`, a, b }] : [];
  });

  // Fork: a deleted part's tag and board are hidden (its memory and history stay).
  const hiddenParts = archivedParts(orgState()?.org);
  const signs = roomSigns(officeState.getLayout()).filter((s) => !hiddenParts.has(s.label));
  const boards = partBoards(officeState.getLayout()).filter((b) => !hiddenParts.has(b.label));
  const placed = new Set(boards.map((b) => b.label));
  const extraBoards = signs.filter((s) => owners[s.label] && !placed.has(s.label));

  return (
    <>
      {(teamLines.length > 0 || messageLines.length > 0) && (
        <svg
          aria-hidden="true"
          className="absolute inset-0 w-full h-full pointer-events-none"
          style={{ zIndex: 1 }}
        >
          <defs>
            <marker
              id="msg-arrow"
              viewBox="0 0 8 8"
              refX="7"
              refY="4"
              markerWidth="8"
              markerHeight="8"
              orient="auto"
            >
              <path d="M0,0 L8,4 L0,8 z" fill="var(--color-accent-bright)" />
            </marker>
          </defs>
          {teamLines.map(({ id, a, b }) => (
            <line key={id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="team-link" />
          ))}
          {messageLines.map(({ key, a, b }) => (
            <line
              key={key}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              className="message-link"
              markerEnd="url(#msg-arrow)"
            />
          ))}
        </svg>
      )}
      {/* Fork: each part board opens that part's board of the day. */}
      {[...boards, ...extraBoards]
        .filter((b) => officeState.onVisibleFloor(b.y))
        .map((b) => (
          <button
            key={`board-${b.label}`}
            title={`${b.label} 오늘 요약`}
            type="button"
            className="board-open absolute -translate-x-1/2 pointer-events-auto"
            style={{
              left: project.toScreenX(b.x),
              top: project.toScreenY(b.y) + (placed.has(b.label) ? 0 : 17),
              borderColor: b.color,
            }}
            onClick={() =>
              dailyBoard.open({
                label: b.label,
                color: b.color,
                members: [...officeState.characters.values()].flatMap((c) => {
                  if (c.isSubagent) return [];
                  const room = seatRoomFor(c, officeState.agentSessions, owners);
                  if ((room ?? partAreaOf(c)) !== b.label) return [];
                  return [
                    {
                      agentId: c.id,
                      name: c.nickname || c.agentName || c.directoryName || `Agent ${c.id}`,
                      role: c.role || (room ? seatTitle(owners[room]) : undefined),
                    },
                  ];
                }),
              })
            }
          >
            {"Today's summary"}
          </button>
        ))}
      {createPortal(<DailyBoard />, document.body)}
      {/* Fork: a sign per named room (its Area), on the wall above it or at its top edge. */}
      {signs
        .filter((sign) => officeState.onVisibleFloor(sign.y + TILE_SIZE))
        .map((sign) => {
          const style = {
            left: project.toScreenX(sign.x),
            top: project.toScreenY(sign.y),
            borderColor: sign.color,
          };
          const body = (
            <>
              <span className="room-sign-dot" style={{ background: sign.color }} />
              {sign.label}
            </>
          );
          const owner = owners[sign.label];
          if (!owner) {
            return (
              <div
                key={`sign-${sign.label}`}
                className="room-sign absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none whitespace-nowrap"
                style={style}
              >
                {body}
              </div>
            );
          }
          // Fork: a room with an owner is a button: their chat, or the launcher.
          return (
            <Fragment key={`sign-${sign.label}`}>
              <button
                type="button"
                className="room-sign room-sign-btn absolute -translate-x-1/2 -translate-y-1/2 pointer-events-auto whitespace-nowrap"
                style={style}
                title={`${owner.kind === 'teammate' ? owner.title : [seatName(owner), seatTitle(owner)].filter(Boolean).join(' · ')}: 대화 열기 · 없으면 띄우기`}
                data-no-translate
                onContextMenu={(e) => {
                  if (!isOrgPart(orgState()?.org, sign.label)) return;
                  e.preventDefault();
                  setSeatRoom(null);
                  setPartMenu(sign.label);
                }}
                onClick={() => {
                  const id = seatAgent(
                    owner,
                    officeState.characters.values(),
                    officeState.agentSessions,
                  );
                  if (id !== undefined && onOpenChat) {
                    setSeatRoom(null);
                    onOpenChat(id);
                  } else {
                    setSeatRoom((r) => (r === sign.label ? null : sign.label));
                  }
                }}
              >
                {body}
              </button>
              {/* On the page, not in this layer: the office's labels draw over the layer. */}
              {seatRoom === sign.label &&
                createPortal(
                  <SeatLauncher
                    room={sign.label}
                    x={(containerRef.current?.getBoundingClientRect().left ?? 0) + style.left}
                    y={(containerRef.current?.getBoundingClientRect().top ?? 0) + style.top + 18}
                    officeState={officeState}
                    onClose={() => setSeatRoom(null)}
                  />,
                  document.body,
                )}
              {partMenu === sign.label &&
                createPortal(
                  <PartDeleteConfirm
                    part={sign.label}
                    x={(containerRef.current?.getBoundingClientRect().left ?? 0) + style.left}
                    y={(containerRef.current?.getBoundingClientRect().top ?? 0) + style.top + 18}
                    onClose={() => setPartMenu(null)}
                  />,
                  document.body,
                )}
            </Fragment>
          );
        })}
      {/* Fork: each floor's label beside the building, by the lift (layout floors). */}
      {(officeState.getLayout().floors ?? [])
        .filter((f) => officeState.onVisibleFloor((f.row + 1) * TILE_SIZE))
        .map((f) => (
          <div
            key={`floor-${f.label}`}
            className="floor-sign absolute -translate-y-1/2 pointer-events-none whitespace-nowrap"
            style={{
              left: project.toScreenX((officeState.getLayout().cols + 0.5) * TILE_SIZE),
              top: project.toScreenY((f.row + f.rows / 2) * TILE_SIZE),
            }}
          >
            {f.label}
          </div>
        ))}
      {agents.map((id) => {
        const c = officeState.characters.get(id);
        if (c && !officeState.onVisibleFloor(c.y)) return null;
        const role = c?.nickname
          ? [c.nickname, c.role].filter(Boolean).join(' · ')
          : (c?.role ?? c?.agentName);
        if (!c || c.isSubagent || (!role && !c.isTeamLead)) return null;
        const sit = sittingOffsetPx(c);
        return (
          <div
            key={`tag-${id}`}
            className="role-tag absolute -translate-x-1/2 pointer-events-none whitespace-nowrap"
            style={{
              left: project.toScreenX(c.x),
              top: project.toScreenY(c.y + sit) + ROLE_TAG_GAP_PX,
              borderColor: c.isTeamLead ? TEAM_LEAD_COLOR : TEAM_ROLE_COLOR,
            }}
          >
            {c.isTeamLead && <span style={{ color: TEAM_LEAD_COLOR }}>★ </span>}
            <span>{role ?? 'LEAD'}</span>
          </div>
        );
      })}
      {allIds.map((id) => {
        const ch = officeState.characters.get(id);
        if (!ch || !officeState.onVisibleFloor(ch.y)) return null;

        const isSelected = selectedId === id;
        const isHovered = hoveredId === id;
        const isSub = ch.isSubagent;

        // Speech bubble (permission dots / done checkmark) — rendered here in
        // the DOM, above the label panels (OVERLAY_BUBBLE_Z_INDEX over the label panels), for every
        // character regardless of label visibility. Mirrors the geometry the
        // canvas renderer used. The idle "Waiting for input" state speaks
        // through its label, not a bubble.
        let bubbleNode = null;
        // Screen y of the bubble's top edge, when one shows: the label stacks above it.
        let bubbleTop: number | null = null;
        if (ch.bubbleType && !(ch.bubbleType === 'waiting' && ch.waitingAwaitingInput)) {
          const cachedBubble = getCachedSprite(
            ch.bubbleType === 'permission' ? BUBBLE_PERMISSION_SPRITE : BUBBLE_WAITING_SPRITE,
            zoom,
          );
          const bubbleSittingOff =
            ch.state === CharacterState.TYPE
              ? BUBBLE_SITTING_OFFSET_PX + sittingOffsetPx(ch) - CHARACTER_SITTING_OFFSET_PX
              : 0;
          const alpha =
            ch.bubbleType === 'waiting' && ch.bubbleTimer < BUBBLE_FADE_DURATION_SEC
              ? ch.bubbleTimer / BUBBLE_FADE_DURATION_SEC
              : 1;
          bubbleTop =
            project.toScreenY(ch.y + bubbleSittingOff - BUBBLE_VERTICAL_OFFSET_PX) -
            (cachedBubble.height + zoom) / dpr;
          bubbleNode = (
            <div
              className="absolute -translate-x-1/2 pointer-events-none"
              style={{
                left: project.toScreenX(ch.x),
                // Bubble bottom sits one sprite pixel above the character's
                // anchor: project the anchor, then lift by the bubble's own
                // device-pixel height plus one zoomed pixel, in CSS px.
                top: bubbleTop,
                opacity: alpha,
                zIndex: OVERLAY_BUBBLE_Z_INDEX,
              }}
            >
              <OverlayBubble cached={cachedBubble} dpr={dpr} />
            </div>
          );
        }

        // Only show the label for hovered or selected agents (unless
        // always-show is on) — the bubble renders regardless.
        if (!alwaysShowOverlay && !isSelected && !isHovered) {
          return bubbleNode && <Fragment key={id}>{bubbleNode}</Fragment>;
        }

        // Position above character: the sprite's top edge (the tallest hair
        // reaches it), or the bubble's when one shows over the head.
        const sittingOffset = sittingOffsetPx(ch);
        const screenX = project.toScreenX(ch.x);
        const screenY = project.toScreenY(ch.y + sittingOffset - TOOL_OVERLAY_VERTICAL_OFFSET);
        const labelBottom = Math.min(screenY, bubbleTop ?? screenY) - TOOL_OVERLAY_GAP_PX;

        // A "Done" agent (finished turn: waiting bubble without awaitingInput)
        // shows ONLY its floating green checkmark bubble, never the label panel
        // (the panel would cover the bubble). Render an empty positioned marker
        // so overlay counts stay stable and hover/select can still bring the
        // panel back. When always-show is off, the early return above already
        // keeps the panel hidden for idle agents.
        // Likewise for a label that gives way: a sub-agent's shows only while
        // hovered or selected, even with always-show on (the lead's label
        // already names the subtask), and a hovered sub-agent's lead hides
        // its own so the sub's isn't covered.
        const isDone = ch.bubbleType === 'waiting' && !ch.waitingAwaitingInput;
        const givesWay = (isSub && !isSelected && !isHovered) || id === hoveredSubParentId;
        if ((isDone && !isSelected && !isHovered) || givesWay) {
          return (
            <Fragment key={id}>
              {bubbleNode}
              <div
                className="absolute"
                style={{ left: screenX, top: screenY, pointerEvents: 'none' }}
                data-testid="agent-overlay"
                data-agent-id={id}
              />
            </Fragment>
          );
        }

        // Get activity text
        const hasWaitingBubble = ch.bubbleType === 'waiting';
        const subHasPermission = isSub && ch.bubbleType === 'permission';
        let activityText: string;
        if (hasWaitingBubble && ch.waitingAwaitingInput) {
          // Idle, waiting on the user -> dedicated label. A finished turn (Stop)
          // shows only the checkmark and falls through to the normal idle text.
          activityText = WAITING_INPUT_ACTIVITY_TEXT;
        } else if (isSub) {
          if (subHasPermission) {
            activityText = 'Needs approval';
          } else {
            // Hover shows the subtask title; SELECTING the sub reveals its live
            // tool activity (watched sub-agents stream it via subagentToolStart).
            const sub = subagentCharacters.find((s) => s.id === id);
            const rows = sub ? subagentTools[sub.parentAgentId]?.[sub.parentToolId] : undefined;
            const activeRow =
              isSelected && rows ? [...rows].reverse().find((t) => !t.done) : undefined;
            activityText = activeRow?.status ?? (sub?.label || 'Subtask');
          }
        } else {
          activityText = getActivityText(
            id,
            agentTools,
            ch.isActive,
            ch.bubbleType,
            ch.waitingAwaitingInput ?? false,
          );
        }

        // Determine dot color
        const tools = agentTools[id];
        const hasPermission = subHasPermission || tools?.some((t) => t.permissionWait && !t.done);
        const hasActiveTools = tools?.some((t) => !t.done);
        const isActive = ch.isActive;
        const hasWaiting = ch.bubbleType === 'waiting';

        let dotColor: string | null = null;
        if (hasPermission || hasWaiting) {
          dotColor = 'var(--color-status-permission)';
        } else if (isActive && hasActiveTools) {
          dotColor = 'var(--color-status-active)';
        }

        // Team info
        const teamRoleLabel = ch.isTeamLead ? 'LEAD' : ch.agentName || null;

        // Context gauge. Every agent gets one — lead, teammate, adopted,
        // headless — as soon as the server reports its context (a cleared
        // session's 0 included: a full gauge). Sub-agents never do: they have
        // no session of their own, so nothing is ever reported for them.
        // Drawn as a health bar: full when the context is empty, draining as
        // it fills (the colour still warns by the share used).
        const contextRatio = ch.contextTokens / ch.maxContextTokens;
        const showContextGauge = !isSub && ch.contextReported === true;

        return (
          <Fragment key={id}>
            {bubbleNode}
            <div
              // The label grows upward from labelBottom, so extra lines and the
              // context gauge never reach down over the head.
              className="absolute flex flex-col items-center -translate-x-1/2 -translate-y-full"
              style={{
                left: screenX,
                top: labelBottom,
                pointerEvents: isSelected ? 'auto' : 'none',
                opacity: alwaysShowOverlay && !isSelected && !isHovered ? 0.75 : 1,
                zIndex: isSelected ? OVERLAY_LABEL_SELECTED_Z_INDEX : OVERLAY_LABEL_Z_INDEX,
              }}
              data-testid="agent-overlay"
              data-agent-id={id}
            >
              <div className="flex items-center border-border px-8 pt-2 pb-4 gap-5 pixel-panel whitespace-nowrap max-w-2xs">
                {dotColor && (
                  <span
                    className={`w-6 h-6 rounded-full shrink-0 ${isActive && !hasPermission && !hasWaiting ? 'pixel-pulse' : ''}`}
                    style={{ background: dotColor }}
                  />
                )}
                <div className="flex flex-col gap-0 overflow-hidden">
                  {teamRoleLabel && (
                    <span
                      className="overflow-hidden text-ellipsis block leading-none"
                      style={{
                        fontSize: 'calc(18px * var(--label-scale, 1))',
                        color: ch.isTeamLead ? TEAM_LEAD_COLOR : TEAM_ROLE_COLOR,
                        fontWeight: ch.isTeamLead ? 'bold' : undefined,
                      }}
                    >
                      {teamRoleLabel}
                    </span>
                  )}
                  <span
                    className="overflow-hidden text-ellipsis block leading-none"
                    style={{
                      fontSize: `calc(${isSub ? 20 : 22}px * var(--label-scale, 1))`,
                      fontStyle: isSub ? 'italic' : undefined,
                    }}
                  >
                    {activityText}
                  </span>
                  {ch.directoryName && (
                    <span className="text-2xs leading-none overflow-hidden text-ellipsis block">
                      {ch.directoryName}
                    </span>
                  )}
                </div>
                {isSelected && !isSub && (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCloseAgent(id);
                    }}
                    title="Close agent"
                    className="ml-2 shrink-0"
                  >
                    {/* The panel's padding favours the text (pb > pt) and the × fills
                        rows 1–5 of its grid: 3px lower centres it on the label line. */}
                    <PixelIcon name="close" className="translate-y-3" />
                  </Button>
                )}
              </div>
              {showContextGauge && (
                <ContextBar
                  used={contextRatio}
                  width={CONTEXT_GAUGE_WIDTH_PX}
                  height={CONTEXT_GAUGE_HEIGHT_PX}
                  style={{ marginTop: CONTEXT_GAUGE_GAP_PX }}
                  title={`${Math.round(contextLeft(contextRatio) * 100)}% context left (${(ch.contextTokens / 1000).toFixed(0)}k of ${(ch.maxContextTokens / 1000).toFixed(0)}k tokens used)`}
                  testId="context-gauge"
                  pct={Math.round(contextRatio * 100)}
                />
              )}
            </div>
          </Fragment>
        );
      })}
    </>
  );
}
