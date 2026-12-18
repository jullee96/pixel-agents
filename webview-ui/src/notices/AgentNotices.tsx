import { TERMINAL_SIDEBAR_WIDTH_PX } from '../constants.js';
import type { OfficeState } from '../office/engine/officeState.js';
import type { ToolActivity } from '../office/types.js';
import { agentLabel, agentNotices, type NoticeKind, pendingTool } from './agentNotices.js';
import { useAgentNotices } from './useAgentNotices.js';

/** How many notices show at once; older ones wait below the fold. */
const MAX_SHOWN = 5;

const KIND: Record<NoticeKind, { label: string; className: string }> = {
  permission: { label: 'Needs your OK', className: 'border-status-permission' },
  input: { label: 'Waiting for your answer', className: 'border-accent' },
  done: { label: 'Done · check the result', className: 'border-status-success' },
};

function ago(at: number): string {
  const min = Math.floor((Date.now() - at) / 60_000);
  return min < 1 ? 'just now' : `${min}m ago`;
}

/**
 * The agents waiting on the user (fork feature), stacked left of the agent cards: who,
 * for what, since when. A click opens that agent's chat window, where the conversation
 * and what to answer are.
 */
export function AgentNotices({
  officeState,
  agentTools,
  onOpen,
  mobile = false,
}: {
  officeState: OfficeState;
  agentTools: Record<number, ToolActivity[]>;
  onOpen: (agentId: number) => void;
  /** Fork: a phone: across the screen under the top bar, not beside the desktop's sidebar. */
  mobile?: boolean;
}) {
  const notices = useAgentNotices();
  if (notices.length === 0) return null;
  return (
    <div
      className={`absolute z-30 flex flex-col gap-6 pointer-events-none ${
        mobile ? 'notices-mobile' : 'top-8 w-[260px]'
      }`}
      style={mobile ? undefined : { right: TERMINAL_SIDEBAR_WIDTH_PX + 8 }}
    >
      {notices.slice(0, MAX_SHOWN).map((n) => {
        const kind = KIND[n.kind];
        const detail = n.kind === 'permission' ? pendingTool(agentTools[n.agentId]) : undefined;
        return (
          <div
            key={n.agentId}
            role="button"
            tabIndex={0}
            onClick={() => onOpen(n.agentId)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onOpen(n.agentId);
            }}
            className={`notice-pop pixel-panel pointer-events-auto cursor-pointer border-l-4 ${kind.className} px-8 py-6 flex flex-col gap-2 hover:bg-btn-hover`}
          >
            <div className="flex items-center gap-6">
              <span className="text-xs text-text-muted">{kind.label}</span>
              <span className="text-2xs text-text-muted ml-auto">{ago(n.at)}</span>
              <button
                type="button"
                aria-label="Dismiss"
                className="text-xs text-text-muted hover:text-text px-2"
                onClick={(e) => {
                  e.stopPropagation();
                  agentNotices.clear(n.agentId);
                }}
              >
                ×
              </button>
            </div>
            <span className="text-sm text-text truncate" data-no-translate>
              {agentLabel(officeState, n.agentId)}
            </span>
            {detail && (
              <span className="text-xs text-text-muted truncate" data-no-translate>
                {detail}
              </span>
            )}
          </div>
        );
      })}
      {notices.length > MAX_SHOWN && (
        <span className="text-2xs text-text-muted self-end">+{notices.length - MAX_SHOWN}</span>
      )}
    </div>
  );
}
