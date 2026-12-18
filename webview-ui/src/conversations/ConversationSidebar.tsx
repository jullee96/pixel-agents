import type { TabStatus } from '../components/AgentCard.js';
import { Button } from '../components/ui/Button.js';
import { CONVERSATION_SIDEBAR_WIDTH_PX, SIDE_PANEL_CONTENT_SHIFT_PX } from '../constants.js';
import { useSlidePanel } from '../hooks/useSlidePanel.js';
import type { OfficeState } from '../office/engine/officeState.js';
import { ConversationList, type ConversationSearchScope } from './ConversationList.js';
import { TeamPanel } from './TeamPanel.js';

/**
 * Left-docked home of the recent conversations (ConversationList) on the
 * desktop (shown and hidden by the button above the zoom buttons), with Settings pinned at its foot (the phone's menu,
 * docked). Pressing a conversation resumes it: the agent comes back as that
 * character, in its old seat when that is free. Standalone only: resuming
 * needs a terminal. The phone has MobileMenu.
 *
 * Opening stretches the panel out (a little past its width, settling back)
 * with its contents sliding in behind; closing fades them and snaps it shut.
 * Shut, it is unmounted once the close has played, so the list stops polling.
 */
interface ConversationSidebarProps {
  open: boolean;
  /** A past conversation pressed: resume it. */
  onResume: (sessionId: string, directoryPath: string) => void;
  /** A running conversation pressed: go to its agent, as its card would. */
  onOpenAgent: (agentId: number) => void;
  statusFor: (agentId: number) => TabStatus | null;
  isSettingsOpen: boolean;
  onToggleSettings: () => void;
  /** Open the conversation search. */
  onSearch?: (scope: ConversationSearchScope) => void;
  /** The team panel's inputs (fork feature). */
  officeState: OfficeState;
  agents: number[];
  onOpenChat: (agentId: number) => void;
  /** Fork: a right-click on a team row opens that agent's menu (at the pointer). */
  onAgentMenu?: (agentId: number, x: number, y: number) => void;
  /** Fold the panel away (fork: a button on the panel itself, beside the office's own). */
  onClose?: () => void;
}

export function ConversationSidebar({
  open,
  onResume,
  onOpenAgent,
  statusFor,
  isSettingsOpen,
  onToggleSettings,
  onSearch,
  officeState,
  agents,
  onOpenChat,
  onAgentMenu,
  onClose,
}: ConversationSidebarProps) {
  const { rendered, shown, panelTransition, contentTransition, onPanelTransitionEnd } =
    useSlidePanel(open, { initiallyOpen: open });

  if (!rendered) return null;

  return (
    // The outer box animates its width and clips; the panel inside keeps its
    // own, pinned to the right edge, so it slides out from behind the left.
    // The overshoot shows as a little more of the panel's background.
    <div
      className="h-full shrink-0 flex justify-end overflow-hidden bg-bg border-r-2 border-border"
      style={{ width: shown ? CONVERSATION_SIDEBAR_WIDTH_PX : 0, transition: panelTransition }}
      onTransitionEnd={onPanelTransitionEnd}
    >
      <aside
        aria-label="Recent conversations"
        data-testid="conversation-sidebar"
        className="relative h-full shrink-0 flex flex-col"
        style={{
          width: CONVERSATION_SIDEBAR_WIDTH_PX - 2,
          transform: shown ? 'none' : `translateX(-${SIDE_PANEL_CONTENT_SHIFT_PX}px)`,
          opacity: shown ? 1 : 0,
          transition: contentTransition,
        }}
      >
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            title="Hide the panel"
            aria-label="Hide the panel"
            className="absolute top-4 right-4 z-10 px-6 text-sm text-text-muted hover:text-text hover:bg-btn-hover"
          >
            «
          </button>
        )}
        <div className="shrink-0 max-h-[45%] overflow-y-auto quiet-scrollbar">
          <TeamPanel
            officeState={officeState}
            agents={agents}
            onOpenChat={onOpenChat}
            onAgentMenu={onAgentMenu}
          />
        </div>
        <ConversationList
          open
          onResume={onResume}
          onOpenAgent={onOpenAgent}
          statusFor={statusFor}
          onSearch={onSearch}
        />
        <div className="p-8 border-t-2 border-border">
          <Button
            size="md"
            icon="settings"
            // Flat until hovered (or open), its icon and label to the left.
            variant={isSettingsOpen ? 'active' : 'ghost'}
            className={`w-full text-left ${isSettingsOpen ? '' : 'text-text! hover:bg-btn-hover'}`}
            onClick={onToggleSettings}
          >
            Settings
          </Button>
        </div>
      </aside>
    </div>
  );
}
