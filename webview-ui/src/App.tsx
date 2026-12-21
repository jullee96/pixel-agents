import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';

import { toMajorMinor } from './changelogData.js';
import { CharactersView } from './characters/ui/CharactersView.js';
import { AgentCardBar } from './components/AgentCardBar.js';
import { AgentMenu } from './components/AgentMenu.js';
import { BottomToolbar } from './components/BottomToolbar.js';
import { BuildingMiniButton, BuildingMinimap } from './components/BuildingMinimap.js';
import { ChangelogModal } from './components/ChangelogModal.js';
import { type ChatAvatar, ChatWindow, type Mentionable } from './components/ChatWindow.js';
import { ConnectionIndicator } from './components/ConnectionIndicator.js';
import { DebugView } from './components/DebugView.js';
import { DirectoryModal } from './components/DirectoryModal.js';
import { DocDock, DocToggleButton } from './components/DocDock.js';
import { openLibrary } from './components/docView.js';
import { EditActionBar } from './components/EditActionBar.js';
import { IntroBubble } from './components/IntroBubble.js';
import { LoadingScene } from './components/LoadingScene.js';
import { MigrationNotice } from './components/MigrationNotice.js';
import { OrgWizard } from './components/OrgWizard.js';
import { SettingsModal } from './components/SettingsModal.js';
import { TerminalDrawer } from './components/TerminalDrawer.js';
import { TerminalHideRibbon } from './components/TerminalHideRibbon.js';
import { Tooltip } from './components/Tooltip.js';
import { Modal } from './components/ui/Modal.js';
import { VersionIndicator } from './components/VersionIndicator.js';
import { MobileZoomLevel, ZoomControls } from './components/ZoomControls.js';
import {
  CONVERSATION_SIDEBAR_WIDTH_PX,
  OFFICE_CANVAS_TEST_ID,
  TERMINAL_DRAWER_RESIZE_HANDLE_PX,
  USAGE_BARS_LEFT_PX,
} from './constants.js';
import type { ConversationSearchScope } from './conversations/ConversationList.js';
import { ConversationSearch } from './conversations/ConversationSearch.js';
import { ConversationSidebar } from './conversations/ConversationSidebar.js';
import { useConversationSidebar } from './conversations/useConversationSidebar.js';
import { useDirectoryEditor } from './hooks/useDirectoryEditor.js';
import { useEditorActions } from './hooks/useEditorActions.js';
import { useEditorKeyboard } from './hooks/useEditorKeyboard.js';
import { useExtensionMessages } from './hooks/useExtensionMessages.js';
import { useIntroTour } from './hooks/useIntroTour.js';
import { useIsMobile } from './hooks/useIsMobile.js';
import { useKeyboardViewport } from './hooks/useKeyboardViewport.js';
import { useLaunchActions } from './hooks/useLaunchActions.js';
import { popClass, usePresence } from './hooks/usePresence.js';
import { useTerminalDrawer } from './hooks/useTerminalDrawer.js';
import { MobileMenu, MobileMenuButton } from './mobile/MobileMenu.js';
import { MobileShell } from './mobile/MobileShell.js';
import { useMobileMenu } from './mobile/useMobileMenu.js';
import { useMobileShell } from './mobile/useMobileShell.js';
import { MusicPlayer } from './music/MusicPlayer.js';
import { AgentNotices } from './notices/AgentNotices.js';
import { agentNotices, pendingTool } from './notices/agentNotices.js';
import { OfficeCanvas } from './office/components/OfficeCanvas.js';
import { ToolOverlay } from './office/components/ToolOverlay.js';
import { EditorState } from './office/editor/editorState.js';
import { EditorToolbar } from './office/editor/EditorToolbar.js';
import { OfficeState } from './office/engine/officeState.js';
import { exportLayoutToFile } from './office/layout/exportLayout.js';
import { isRotatable } from './office/layout/furnitureCatalog.js';
import { migrateLayoutColors } from './office/layout/layoutSerializer.js';
import { overlayProjection } from './office/projection.js';
import { getPetCount } from './office/sprites/petSpriteData.js';
import { type Character, EditTool, type OfficeLayout, TILE_SIZE } from './office/types.js';
import { orgState, subscribeOrg } from './org/orgStore.js';
import { isBrowserRuntime, isE2E } from './runtime.js';
import { installTestHooks } from './testHooks.js';
import { transport } from './transport/index.js';
import { UsageBars, UsageMiniButton } from './usage/UsageBars.js';
import { useUsageBridge } from './usage/useUsageBridge.js';

// Game state lives outside React — updated imperatively by message handlers
const officeStateRef = { current: null as OfficeState | null };
const editorState = new EditorState();

// Test-only observability hooks (message/sound logs, addAgent wrapper, selectAgent).
// Installed only under the e2e harness so they never patch prototypes or grow
// unbounded logs in a real user's session.
if (isE2E) installTestHooks(officeStateRef);

function getOfficeState(): OfficeState {
  if (!officeStateRef.current) {
    officeStateRef.current = new OfficeState();
  }
  return officeStateRef.current;
}

/** An agent's chat face (fork feature). */
function agentAvatar(agentId: number): ChatAvatar | undefined {
  return chatAvatar(getOfficeState().characters.get(agentId));
}

/** A character as a chat face. */
function chatAvatar(c: Character | undefined): ChatAvatar | undefined {
  if (!c) return undefined;
  return {
    palette: c.palette,
    repeat: c.repeat,
    name: c.nickname || c.role || c.agentName || '',
  };
}

/** A teammate's chat face by teammate name, from the open agent's own team first. */
function teammateAvatar(name: string, agentId: number): ChatAvatar | undefined {
  const os = getOfficeState();
  const me = os.characters.get(agentId);
  const lead = me?.leadAgentId ?? me?.id;
  const all = [...os.characters.values()].filter((c) => c.agentName === name);
  return chatAvatar(all.find((c) => c.leadAgentId === lead) ?? all[0]);
}

function App() {
  // Browser runtime (dev or static dist): dispatch mock messages after the
  // useExtensionMessages listener has been registered.
  useEffect(() => {
    // browserMock is for Vite dev mode only (UI prototyping without a server).
    // In standalone server mode, the server sends all state over WebSocket.
    // In VS Code mode, the extension sends all state via postMessage.
    if (isBrowserRuntime && import.meta.env.DEV) {
      void import('./browserMock.js').then(({ dispatchMockMessages }) => dispatchMockMessages());
    }
  }, []);

  const editor = useEditorActions(getOfficeState, editorState);

  const isEditDirty = useCallback(
    () => editor.isEditMode && editor.isDirty,
    [editor.isEditMode, editor.isDirty],
  );

  const {
    agents,
    selectedAgent,
    agentTools,
    agentStatuses,
    agentSeenActivity,
    subagentTools,
    subagentCharacters,
    layoutReady,
    layoutWasReset,
    loadedAssets,
    directories,
    directoryRejection,
    directorySaved,
    directorySuggestions,
    agentDirectoryNames,
    externalAssetDirectories,
    lastSeenVersion,
    extensionVersion,
    watchAllSessions,
    setWatchAllSessions,
    alwaysShowLabels,
    ghostHeadlessAgents,
    setGhostHeadlessAgents,
    hooksEnabled,
    hooksInstalled,
    hooksStatusSeq,
    hooksInfoShown,
    consentRequest,
    dismissConsentRequest,
    areaMappings,
    setAreaMappings,
    showAreas,
    setShowAreas,
    bypassPermissions,
    setBypassPermissions,
    showHostDirectories,
    setShowHostDirectories,
    officeReadOnly,
    terminalAvailable,
    terminalUnavailableReason,
    terminalAgentIds,
    cardAgents,
    saveCardOrder,
  } = useExtensionMessages(getOfficeState, editor.setLastSavedLayout, isEditDirty);
  const usage = useUsageBridge();

  // The agent whose chat window is open (right-click on its character).
  const [chatAgentId, setChatAgentId] = useState<number | null>(null);
  /** Fork: the agent whose menu is open (a right-click on its character), and where. */
  const [agentMenu, setAgentMenu] = useState<{ id: number; x: number; y: number } | null>(null);
  const chatCharacter =
    chatAgentId !== null ? getOfficeState().characters.get(chatAgentId) : undefined;
  /** Fork: the agents the chat's "@" menu offers: everyone else, the open chat's team first. */
  const mentionables = (): Mentionable[] => {
    const os = getOfficeState();
    const me = chatAgentId !== null ? os.characters.get(chatAgentId) : undefined;
    const myTeam = me ? (me.leadAgentId ?? me.id) : null;
    return [...os.characters.values()]
      .filter((c) => !c.isSubagent && c.id !== chatAgentId)
      .map((c) => ({
        id: c.id,
        name: c.nickname || c.role || c.agentName || c.directoryName || `Agent ${c.id}`,
        sub: c.agentName ?? c.directoryName ?? '',
        palette: c.palette,
        repeat: c.repeat,
        mine: (c.leadAgentId ?? c.id) === myTeam,
      }))
      .sort((a, b) => Number(b.mine) - Number(a.mine));
  };
  const menuCharacter =
    agentMenu !== null ? getOfficeState().characters.get(agentMenu.id) : undefined;
  const chatTitle =
    chatCharacter?.agentName ?? chatCharacter?.directoryName ?? `Agent ${chatAgentId ?? ''}`;

  // Show migration notice once layout reset is detected
  const [migrationNoticeDismissed, setMigrationNoticeDismissed] = useState(false);
  const showMigrationNotice = layoutWasReset && !migrationNoticeDismissed;

  const [isChangelogOpen, setIsChangelogOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  // Fork: the organization setup wizard: opens by itself once while nothing is set
  // ('auto', whose "Later" stops that), or from Settings ('manual').
  const org = useSyncExternalStore(subscribeOrg, orgState);
  const [orgWizard, setOrgWizard] = useState<'auto' | 'manual' | null>(null);
  const orgAutoShown = useRef(false);
  useEffect(() => {
    if (orgAutoShown.current || !isBrowserRuntime || officeReadOnly) return;
    if (!org || org.org || org.dismissed) return;
    orgAutoShown.current = true;
    setOrgWizard('auto');
  }, [org, officeReadOnly]);
  // The Layout editor's panel, kept on screen while it rolls shut.
  const editorPanel = usePresence(editor.isEditMode);
  const sidebar = useConversationSidebar(terminalAvailable, officeReadOnly);
  const { hasSidebar } = sidebar;
  // The phone menu (recent conversations + Settings).
  const menu = useMobileMenu();
  const [isCharactersOpen, setIsCharactersOpen] = useState(false);
  const openCharacters = useCallback(() => {
    setIsSettingsOpen(false);
    setIsCharactersOpen(true);
  }, []);
  const closeCharacters = useCallback(() => setIsCharactersOpen(false), []);
  const [isHooksInfoOpen, setIsHooksInfoOpen] = useState(false);
  const [hooksTooltipDismissed, setHooksTooltipDismissed] = useState(false);
  const [isDebugMode, setIsDebugMode] = useState(false);
  const [alwaysShowOverlay, setAlwaysShowOverlay] = useState(false);

  // Mobile shell (phones, touch tablets): office and terminal as sliding
  // full-screen pages with the cards in a bottom bar. Desktop keeps the
  // right-docked drawer.
  const isMobile = useIsMobile();
  // Software keyboard: whether it is up (the key bar shows), and the height
  // to clamp the shell to so the terminal shrinks (and the PTY resizes)
  // instead of hiding its input line under the keys (iOS only — Android
  // resizes the layout viewport itself).
  const keyboard = useKeyboardViewport(isMobile);
  // The office's imperative character selection, mirrored into React so the
  // card bars can restyle the focused agent's card on canvas taps.
  const focusedAgentId = useSyncExternalStore(
    useCallback((onChange: () => void) => getOfficeState().subscribeSelection(onChange), []),
    () => getOfficeState().selectedAgentId,
  );

  // Standalone only: every input here stays false/empty under VS Code. Owns the
  // active tab on both shells; the desktop-only bits (isOpen, width, resize)
  // are simply unread on mobile, where the sliding track plays the drawer.
  const terminalDrawer = useTerminalDrawer({
    terminalAgentIds,
    getOfficeState,
    agentTools,
    agentStatuses,
    agentSeenActivity,
    besidePx: hasSidebar && sidebar.open ? CONVERSATION_SIDEBAR_WIDTH_PX : 0,
  });

  const { launch: launchIntoDirectory, resume: resumeAndFocus } = useLaunchActions(
    terminalDrawer.expectLaunch,
  );
  const mobileShell = useMobileShell({
    getOfficeState,
    terminalAgentIds,
    drawer: terminalDrawer,
    focusedAgentId,
    launchAgent: launchIntoDirectory,
  });

  // A launched or resumed agent comes in focused: once its terminal opens (the
  // pane and the active card already switch to it), select its character so
  // the office follows it and its card is tinted, and on the phone slide over
  // to it. Both are async — the server announces agentCreated, then
  // terminalSessionOpened — so the character exists by the time the drawer
  // reports the new pane. Only our own launches and resumes: the office is the
  // app's main screen, so a reload that re-announces live sessions must land
  // on the office.
  // Fork: the open chat's agent is mid-turn (its card's dot is blue), and its live tool.
  const chatWorking = chatAgentId !== null && terminalDrawer.statusFor(chatAgentId) === 'working';
  const chatActivity =
    chatAgentId !== null
      ? [...(agentTools[chatAgentId] ?? [])].reverse().find((t) => !t.done)?.status
      : undefined;
  const { lastLaunched } = terminalDrawer;
  const { showTerminal: showMobileTerminal } = mobileShell;
  useEffect(() => {
    if (!lastLaunched) return;
    getOfficeState().selectAndFollow(lastLaunched.agentId);
    if (isMobile) showMobileTerminal();
    // Keyed on the launch alone: a later breakpoint change must not slide.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastLaunched]);

  const currentMajorMinor = toMajorMinor(extensionVersion);

  const handleWhatsNewDismiss = useCallback(() => {
    transport.send({ type: 'setLastSeenVersion', version: currentMajorMinor });
  }, [currentMajorMinor]);

  const handleOpenChangelog = useCallback(() => {
    setIsChangelogOpen(true);
    transport.send({ type: 'setLastSeenVersion', version: currentMajorMinor });
  }, [currentMajorMinor]);

  // Sync alwaysShowOverlay from persisted settings
  useEffect(() => {
    setAlwaysShowOverlay(alwaysShowLabels);
  }, [alwaysShowLabels]);

  const directoryEditor = useDirectoryEditor({
    directories,
    directoryRejection,
    directorySaved,
    areaMappings,
    setAreaMappings,
    getOfficeState,
  });

  const handleToggleDebugMode = useCallback(() => setIsDebugMode((prev) => !prev), []);
  const handleToggleAlwaysShowOverlay = useCallback(() => {
    setAlwaysShowOverlay((prev) => {
      const newVal = !prev;
      transport.send({ type: 'setAlwaysShowLabels', enabled: newVal });
      return newVal;
    });
  }, []);

  // Toggle "Display headless as ghosts". setGhostHeadlessAgents also updates the
  // renderer's module copy, so the office redraws on the next frame.
  const handleToggleGhostHeadlessAgents = useCallback(() => {
    const next = !ghostHeadlessAgents;
    setGhostHeadlessAgents(next);
    transport.send({ type: 'setGhostHeadlessAgents', enabled: next });
  }, [ghostHeadlessAgents, setGhostHeadlessAgents]);

  const handleSelectAgent = useCallback((id: number) => {
    transport.send({ type: 'focusAgent', id });
  }, []);

  // The Intro's wire-facing state machine — which asks survive being mooted,
  // when a hooksStatus is this tour's install verdict — lives in useIntroTour
  // (pure reducer in introTourState.ts); the App only wires it to the bubble.
  const {
    intro,
    installFailed,
    installPending,
    onChoice: handleConsentChoice,
    onClose: handleIntroClose,
  } = useIntroTour({ consentRequest, hooksInstalled, hooksStatusSeq, dismissConsentRequest });

  // The Settings surface renders one provider today; its checkbox binds to
  // the Claude row of the per-provider install-state map.
  const claudeHooksInstalled = hooksInstalled['claude'] === true;

  // Mutate Directory→Area mappings locally + send to server. Updates OfficeState in
  // the same tick so a follow-up agentCreated picks up the new mapping.
  const handleAreaMappingChange = useCallback(
    (directoryName: string, areaLabel: string, action: 'add' | 'remove') => {
      const current = areaMappings[directoryName] ?? [];
      let nextLabels: string[];
      if (action === 'add') {
        if (current.includes(areaLabel)) return;
        nextLabels = [...current, areaLabel];
      } else {
        nextLabels = current.filter((l) => l !== areaLabel);
      }
      const next = { ...areaMappings };
      if (nextLabels.length === 0) {
        delete next[directoryName];
      } else {
        next[directoryName] = nextLabels;
      }
      setAreaMappings(next);
      getOfficeState().setAreaMappings(next);
      transport.send({ type: 'saveAreaMappings', mappings: next });
    },
    [areaMappings, setAreaMappings],
  );

  // Toggle global Show Areas — persisted via setShowAreas message; runs server-
  // side through configPersistence.
  const onToggleShowAreas = useCallback(() => {
    const next = !showAreas;
    setShowAreas(next);
    transport.send({ type: 'setShowAreas', enabled: next });
  }, [showAreas, setShowAreas]);

  // When AREA_PAINT is active in the editor, force the overlay on even if the
  // user has toggled Show Areas off globally — they need to see what they're
  // editing. The selected area's overlay is alpha-bumped via activeAreaLabel.
  const isEditingAreas = editor.isEditMode && editorState.activeTool === EditTool.AREA_PAINT;
  const effectiveShowAreas = isEditingAreas || showAreas;
  const activeAreaLabel = isEditingAreas ? editor.selectedAreaLabel : null;

  // e2e: register the component-scoped editor-action drivers + the effective
  // show-areas gate on the test-hooks namespace (module-load installTestHooks
  // can't reach these React callbacks). The action drivers bypass canvas
  // pixel→tile geometry — the handlers still own undo/dirty/rebuild; for specs
  // that drive the real canvas gesture instead, getTileCenter projects a tile
  // to canvas CSS pixels with the renderer's own zoom + pan. Guarded on isE2E.
  useEffect(() => {
    if (!isE2E || typeof window === 'undefined') return;
    const hooks = (window.__pixelAgentsTestHooks ??= {});
    hooks.editorTileAction = (col, row) => editor.handleEditorTileAction(col, row);
    hooks.editorEraseAction = (col, row) => editor.handleEditorEraseAction(col, row);
    hooks.editorDrop = (uid, col, row, duplicate = false) =>
      editor.handleDrop(uid, col, row, { duplicate });
    hooks.getTileCenter = (col, row) => {
      const canvas = document.querySelector(`[data-testid="${OFFICE_CANVAS_TEST_ID}"]`);
      if (!canvas) return null;
      const projection = overlayProjection(
        getOfficeState().getLayout(),
        canvas.getBoundingClientRect(),
        editor.zoom,
        editor.panRef.current,
        window.devicePixelRatio || 1,
      );
      return {
        x: projection.toScreenX((col + 0.5) * TILE_SIZE),
        y: projection.toScreenY((row + 0.5) * TILE_SIZE),
      };
    };
    hooks.getShowAreas = () => effectiveShowAreas;
  }, [
    editor.handleEditorTileAction,
    editor.handleEditorEraseAction,
    editor.handleDrop,
    editor.zoom,
    editor.panRef,
    effectiveShowAreas,
  ]);

  const containerRef = useRef<HTMLDivElement>(null);

  const [editorTickForKeyboard, setEditorTickForKeyboard] = useState(0);
  useEditorKeyboard(
    // the Characters view has its own undo and shortcuts
    editor.isEditMode && !isCharactersOpen,
    editorState,
    editor.handleDeleteSelected,
    editor.handleRotateSelected,
    editor.handleToggleState,
    editor.handleUndo,
    editor.handleRedo,
    useCallback(() => setEditorTickForKeyboard((n) => n + 1), []),
    editor.handleToggleEditMode,
  );

  const handleCloseAgent = useCallback((id: number) => {
    transport.send({ type: 'closeAgent', id });
  }, []);

  // Desktop card click. A card with a terminal pane is its tab: show that
  // pane and select + follow the character. Without one (VS Code, or a
  // watch-only standalone session) ask the host to raise the agent's own
  // terminal — VS Code shows the editor terminal, standalone has nothing to
  // show — and select its character so the office follows the click.
  const { select: selectTerminal, close: closeTerminal } = terminalDrawer;
  // Fork: an agent's chat opens where its terminal would (desktop; a card click, a
  // right-click on its character, its team-panel row or a notice), as a popup on a phone.
  // Opening it answers the agent's call for attention: its bubble and notice go.
  const openChat = (id: number) => {
    getOfficeState().dismissBubble(id);
    agentNotices.clear(id);
    setChatAgentId(id);
    if (!isMobile) closeTerminal();
  };
  // The chat's Terminal button: the agent's own terminal, or (a Teammate) its Lead's.
  const terminalFor = (id: number): number | undefined => {
    const leadId = getOfficeState().characters.get(id)?.leadAgentId;
    if (terminalAgentIds.includes(id)) return id;
    return leadId !== undefined && terminalAgentIds.includes(leadId) ? leadId : undefined;
  };
  const chatTerminalId = chatAgentId !== null ? terminalFor(chatAgentId) : undefined;
  // A character clicked in the office (a sub-agent stands for its parent). Fork: its
  // chat opens (desktop: where the terminal would; phone: a sliding sheet). The chat's
  // Terminal button reveals the terminal; on a phone the office also follows the tap.
  const handleClick = (agentId: number) => {
    const os = getOfficeState();
    const focusId = os.terminalOwnerOf(agentId);
    if (isMobile) {
      transport.send({ type: 'focusAgent', id: focusId });
      os.selectAndFollow(focusId);
    }
    openChat(focusId);
  };
  const handleCardSelect = (agentId: number) => {
    openChat(agentId);
    getOfficeState().selectAndFollow(agentId);
  };
  // A terminal shown by other means (a launch, the Terminal button) takes the chat's place.
  const terminalShown = terminalDrawer.isOpen;
  useEffect(() => {
    if (terminalShown && !isMobile) setChatAgentId(null);
  }, [terminalShown, isMobile]);
  const chatDocked = !isMobile && chatAgentId !== null && !terminalShown;
  // Fork: on load the panel shows the team lead's chat (once the lead is known).
  const leadChatOpened = useRef(false);
  useEffect(() => {
    if (isMobile) return;
    const timer = setInterval(() => {
      if (leadChatOpened.current) return clearInterval(timer);
      const lead = [...getOfficeState().characters.values()].find(
        (c) => c.isTeamLead && !c.isSubagent,
      );
      if (!lead) return;
      leadChatOpened.current = true;
      setChatAgentId((id) => id ?? lead.id);
    }, 500);
    const stop = setTimeout(() => clearInterval(timer), 15_000);
    return () => {
      clearInterval(timer);
      clearTimeout(stop);
    };
  }, [isMobile]);

  // A running conversation pressed in the desktop sidebar: its agent, as its
  // card would show it (its terminal pane, or focus without one). The phone's
  // menu takes mobileShell.openAgent.
  // The conversation search: open (and where it looks) or null.
  const [conversationSearch, setConversationSearch] = useState<ConversationSearchScope | null>(
    null,
  );

  // Fork: a card click already selects and follows the character, then opens its chat.
  const openAgentFromSidebar = handleCardSelect;

  const officeState = getOfficeState();

  // Merged set of Directories the Areas dropdown can map: host-contributed ones plus
  // every distinct Directory an agent has run in this session (deduped by name; name
  // is the areaMappings key / seat-bias identity, path is only the React list key).
  const areaDirectories = useMemo(() => {
    const byName = new Map<string, { name: string; path: string }>();
    for (const f of directories) byName.set(f.name, f);
    for (const name of agentDirectoryNames) {
      if (!byName.has(name)) byName.set(name, { name, path: name });
    }
    return [...byName.values()];
  }, [directories, agentDirectoryNames]);

  // The Areas the office defines, offered as a multi-select in the Directory
  // modal. Read straight off the layout (imperative state) on each render, so a
  // layout that loaded — or an Area just added in the editor — is in the list
  // the next time the modal opens.
  const areaLabels = (officeState.getLayout().areas ?? []).map((area) => area.label);

  // Areas authoring is available when the layout already defines areas, or when
  // there is at least one mappable Directory. Decouples the Areas UI from VS Code
  // multi-root workspaces (fixes single-root VS Code AND standalone, where
  // directories is always empty).
  const areasAvailable =
    (officeState.getLayout().areas?.length ?? 0) > 0 || areaDirectories.length > 0;

  const handleExportLayout = useCallback(() => {
    exportLayoutToFile(getOfficeState().getLayout());
  }, []);

  const handleImportLayout = useCallback(
    (file: File) => {
      // Browser-native import (standalone): read + validate + apply directly,
      // bypassing the layoutLoaded message whose dirty guard would skip it.
      if (
        isEditDirty() &&
        !window.confirm('Replace the current layout? Unsaved edits will be lost.')
      ) {
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const imported = JSON.parse(String(reader.result)) as Record<string, unknown>;
          // Match the VS Code guard, plus the furniture-array check VS Code omits
          // (migrate + rebuild iterate furniture and would throw on a non-array).
          if (
            imported.version !== 1 ||
            !Array.isArray(imported.tiles) ||
            !Array.isArray(imported.furniture)
          ) {
            window.alert('Invalid layout file.');
            return;
          }
          const migrated = migrateLayoutColors(imported as unknown as OfficeLayout);
          getOfficeState().rebuildFromLayout(migrated);
          editor.setLastSavedLayout(migrated);
          transport.send({
            type: 'saveLayout',
            layout: migrated as unknown as Record<string, unknown>,
          });
          editor.markClean();
        } catch {
          window.alert('Failed to read or parse layout file.');
        }
      };
      reader.readAsText(file);
    },
    [isEditDirty, editor],
  );

  // Force dependency on editorTickForKeyboard to propagate keyboard-triggered re-renders
  void editorTickForKeyboard;

  // Show "Press R to rotate" hint when a rotatable item is selected or being placed
  const showRotateHint =
    editor.isEditMode &&
    (() => {
      if (editorState.selectedFurnitureUid) {
        const item = officeState
          .getLayout()
          .furniture.find((f) => f.uid === editorState.selectedFurnitureUid);
        if (item && isRotatable(item.type)) return true;
      }
      if (
        editorState.activeTool === EditTool.FURNITURE_PLACE &&
        isRotatable(editorState.placingType)
      ) {
        return true;
      }
      return false;
    })();

  if (!layoutReady) {
    return <LoadingScene />;
  }

  // The office region is shared by both shells: desktop mounts it as the
  // flexing left half of the split view (the terminal panel docks beside it);
  // mobile mounts it as the first page of the sliding track. containerRef
  // (ToolOverlay geometry) rides along either way.
  const officeRegion = (
    <div
      ref={containerRef}
      className={`relative h-full overflow-hidden ${isMobile ? 'w-full' : 'flex-1 min-w-0'}`}
    >
      <OfficeCanvas
        officeState={officeState}
        onClick={handleClick}
        isEditMode={editor.isEditMode}
        editorState={editorState}
        onEditorTileAction={editor.handleEditorTileAction}
        onEditorEraseAction={editor.handleEditorEraseAction}
        onEditorSelectionChange={editor.handleEditorSelectionChange}
        onDeleteSelected={editor.handleDeleteSelected}
        onRotateSelected={editor.handleRotateSelected}
        onDrop={editor.handleDrop}
        editorTick={editor.editorTick}
        zoom={editor.zoom}
        onZoomChange={editor.handleZoomChange}
        panRef={editor.panRef}
        showAreas={effectiveShowAreas}
        activeAreaLabel={activeAreaLabel}
        tapSelectsFirst={isMobile}
        onOpenChat={openChat}
        onAgentMenu={isMobile ? undefined : (id, x, y) => setAgentMenu({ id, x, y })}
        onOpenLibrary={isMobile ? undefined : openLibrary}
      />

      {!isDebugMode ? (
        <>
          {/* Mobile: pinch replaces the zoom buttons, and the toolbar's
                jobs move to the card bar (+) and the floating Settings button. */}
          {isMobile ? (
            <MobileZoomLevel zoom={editor.zoom} />
          ) : (
            <ZoomControls
              zoom={editor.zoom}
              onZoomChange={editor.handleZoomChange}
              sidebar={hasSidebar ? { open: sidebar.open, onToggle: sidebar.toggle } : undefined}
              extra={
                <>
                  {usage.status?.installed && (
                    <UsageMiniButton
                      limits={usage.limits}
                      providerName={usage.status.providerName}
                    />
                  )}
                  <BuildingMiniButton officeState={officeState} />
                  <DocToggleButton />
                </>
              }
            />
          )}
          {/* Desktop: usage card (Settings → Usage Bars) and the building minimap
              stack at top-left, building under the usage card. Mobile: usage top-left,
              building as a chip top-right. */}
          {isMobile ? (
            <>
              <BuildingMinimap officeState={officeState} mobile />
              {usage.status?.installed && (
                <UsageBars limits={usage.limits} providerName={usage.status.providerName} mobile />
              )}
            </>
          ) : (
            <div className="top-left-stack" style={{ left: USAGE_BARS_LEFT_PX }}>
              {usage.status?.installed && (
                <UsageBars
                  limits={usage.limits}
                  providerName={usage.status.providerName}
                  mobile={false}
                />
              )}
              <BuildingMinimap officeState={officeState} mobile={false} />
            </div>
          )}

          {/* Vignette overlay */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{ background: 'var(--vignette)' }}
          />

          {!isMobile && <DocDock shareTo={chatDocked ? chatAgentId : null} />}

          {editor.isEditMode && editor.isDirty && (
            <EditActionBar editor={editor} editorState={editorState} />
          )}

          {showRotateHint && (
            <div
              className="absolute left-1/2 -translate-x-1/2 z-11 bg-accent-bright text-white text-sm py-3 px-8 rounded-none border-2 border-accent shadow-pixel pointer-events-none whitespace-nowrap"
              style={{ top: editor.isDirty ? 64 : 8 }}
            >
              Rotate (R)
            </div>
          )}

          {editorPanel.mounted &&
            (() => {
              const selUid = editorState.selectedFurnitureUid;
              const selColor = selUid
                ? (officeState.getLayout().furniture.find((f) => f.uid === selUid)?.color ?? null)
                : null;
              return (
                <EditorToolbar
                  className={popClass(editorPanel.closing)}
                  activeTool={editorState.activeTool}
                  selectedTileType={editorState.selectedTileType}
                  selectedFurnitureType={editorState.placingType}
                  selectedFurnitureUid={selUid}
                  selectedFurnitureColor={selColor}
                  floorColor={editorState.floorColor}
                  wallColor={editorState.wallColor}
                  selectedWallSet={editorState.selectedWallSet}
                  onToolChange={editor.handleToolChange}
                  onTileTypeChange={editor.handleTileTypeChange}
                  onFloorColorChange={editor.handleFloorColorChange}
                  onWallColorChange={editor.handleWallColorChange}
                  onWallSetChange={editor.handleWallSetChange}
                  onSelectedFurnitureColorChange={editor.handleSelectedFurnitureColorChange}
                  pickedFurnitureColor={editorState.pickedFurnitureColor}
                  onPickedFurnitureColorChange={editor.handlePickedFurnitureColorChange}
                  onColorPickToggle={editor.handleColorPickToggle}
                  onFurnitureTypeChange={editor.handleFurnitureTypeChange}
                  loadedAssets={loadedAssets}
                  activePetTypes={officeState.getActivePetTypes()}
                  petCount={getPetCount()}
                  onPetToggle={editor.handlePetToggle}
                  carpetVariant={editor.carpetVariant}
                  carpetColor={editor.carpetColor}
                  carpetAccentColor={editor.carpetAccentColor}
                  onCarpetVariantChange={editor.handleCarpetVariantChange}
                  onCarpetColorChange={editor.handleCarpetColorChange}
                  onCarpetAccentColorChange={editor.handleCarpetAccentColorChange}
                  areas={officeState.getLayout().areas ?? []}
                  selectedAreaLabel={editor.selectedAreaLabel}
                  directories={areaDirectories}
                  areasAvailable={areasAvailable}
                  areaMappings={areaMappings}
                  onSelectArea={editor.handleSelectArea}
                  onAddArea={editor.handleAddArea}
                  onRemoveArea={editor.handleRemoveArea}
                  onRenameArea={editor.handleRenameArea}
                  onAreaColorChange={editor.handleAreaColorChange}
                  onAreaMappingChange={handleAreaMappingChange}
                />
              );
            })()}

          {/* The office's own layer: the characters' labels and bubbles stack
              among themselves (OVERLAY_*_Z_INDEX) inside this box, which sits
              at z 0 — so every piece of UI over the office (zoom buttons,
              toolbar, cards, editor panels) always draws above them. */}
          <div className="absolute inset-0 z-0 pointer-events-none">
            <AgentNotices
              officeState={officeState}
              agentTools={agentTools}
              onOpen={openChat}
              mobile={isMobile}
            />
            <ToolOverlay
              officeState={officeState}
              agents={agents}
              agentTools={agentTools}
              subagentTools={subagentTools}
              subagentCharacters={subagentCharacters}
              containerRef={containerRef}
              zoom={editor.zoom}
              panRef={editor.panRef}
              onCloseAgent={handleCloseAgent}
              alwaysShowOverlay={alwaysShowOverlay}
              onOpenChat={openChat}
            />
          </div>
        </>
      ) : (
        <DebugView
          agents={agents}
          selectedAgent={selectedAgent}
          agentTools={agentTools}
          agentStatuses={agentStatuses}
          subagentTools={subagentTools}
          officeState={officeState}
          onSelectAgent={handleSelectAgent}
        />
      )}

      {/* Hooks first-run tooltip. Gated on hooksInstalled (the hooksStatus
          message), NOT the hooksEnabled preference: hooksEnabled defaults true
          while first-run consent is still pending, and announcing "Instant
          Detection Active" before anything is installed would be a lie. */}
      {hooksEnabled && claudeHooksInstalled && !hooksInfoShown && !hooksTooltipDismissed && (
        <Tooltip
          title="Instant Detection Active"
          position="top-right"
          onDismiss={() => {
            setHooksTooltipDismissed(true);
            transport.send({ type: 'setHooksInfoShown' });
          }}
        >
          <span className="text-sm text-text leading-none">
            Your agents now respond in real-time.{' '}
            <span
              className="text-accent cursor-pointer underline"
              onClick={() => {
                setIsHooksInfoOpen(true);
                setHooksTooltipDismissed(true);
                transport.send({ type: 'setHooksInfoShown' });
              }}
            >
              View more
            </span>
          </span>
        </Tooltip>
      )}

      {officeReadOnly && (
        <div className="absolute mobile-safe-top left-1/2 -translate-x-1/2 z-10 text-sm text-text-muted pointer-events-none select-none whitespace-nowrap">
          View only
        </div>
      )}

      {/* A read-only office gets no toolbar: launching, layout editing and every
          setting would be refused by the server anyway. */}
      {!isMobile && !officeReadOnly && (
        <BottomToolbar
          isEditMode={editor.isEditMode}
          onToggleEditMode={editor.handleToggleEditMode}
          isSettingsOpen={isSettingsOpen}
          onToggleSettings={() => setIsSettingsOpen((v) => !v)}
          // Where there is a conversation sidebar, Settings lives only at its
          // foot (shut, it is one click away), never also in the toolbar.
          showSettings={!hasSidebar}
          isCharactersOpen={isCharactersOpen}
          onOpenCharacters={openCharacters}
          directories={directories}
          onAddDirectory={directoryEditor.add}
          onEditDirectory={directoryEditor.edit}
          terminalAvailable={terminalAvailable}
          terminalUnavailableReason={terminalUnavailableReason}
          onLaunch={launchIntoDirectory}
        />
      )}

      {/* Mobile: the menu button floats top-left; the menu holds the recent
            conversations and Settings (the layout editor stays desktop-only —
            its tools are drag/hover-driven). The roster opens from the arrow
            on the + card (MobileAgentBar). */}
      {isMobile && !isDebugMode && !officeReadOnly && (
        <MobileMenuButton active={menu.open} onClick={menu.show} />
      )}

      {/* The office radio: bottom-right, centred on a phone (the version label sits above it). */}
      {!isDebugMode && <MusicPlayer mobile={isMobile} />}

      <VersionIndicator
        currentVersion={extensionVersion}
        lastSeenVersion={lastSeenVersion}
        hideUpdateNotice={officeReadOnly}
        onDismiss={handleWhatsNewDismiss}
        onOpenChangelog={handleOpenChangelog}
      />

      {intro && (
        <IntroBubble
          officeState={officeState}
          headline={intro.headline}
          disclosure={intro.disclosure}
          containerRef={containerRef}
          zoom={editor.zoom}
          panRef={editor.panRef}
          installFailed={installFailed}
          installPending={installPending}
          onChoice={handleConsentChoice}
          onClose={handleIntroClose}
          escapeSuppressed={
            isSettingsOpen ||
            isCharactersOpen ||
            isChangelogOpen ||
            isHooksInfoOpen ||
            showMigrationNotice ||
            editor.isEditMode
          }
        />
      )}

      <ConnectionIndicator />
    </div>
  );

  return (
    // Desktop: split view — the office region flexes to fill the space left of
    // the terminal panel. Mobile: a column — the sliding office/terminal track
    // on top, the agent-card bar pinned along the bottom.
    <div
      className={`w-full h-full relative overflow-hidden flex ${isMobile ? 'flex-col' : ''}`}
      style={
        isMobile && keyboard.clampHeight !== null ? { height: keyboard.clampHeight } : undefined
      }
    >
      {isMobile ? (
        <MobileShell
          office={officeRegion}
          shell={mobileShell}
          drawer={terminalDrawer}
          agentIds={cardAgents}
          terminalAgentIds={terminalAgentIds}
          focusedAgentId={focusedAgentId}
          terminalAvailable={terminalAvailable}
          terminalUnavailableReason={terminalUnavailableReason}
          directories={directories}
          onAddDirectory={directoryEditor.add}
          onEditDirectory={directoryEditor.edit}
          onCloseAgent={handleCloseAgent}
          onOpenChat={handleClick}
          onReorder={officeReadOnly ? undefined : saveCardOrder}
          onOpenCharacters={officeReadOnly ? undefined : openCharacters}
          keyboardOpen={keyboard.keyboardOpen}
          menuSwipe={officeReadOnly ? undefined : menu.swipe}
        />
      ) : (
        <>
          {hasSidebar && (
            <ConversationSidebar
              open={sidebar.open}
              onResume={resumeAndFocus}
              onOpenAgent={openAgentFromSidebar}
              statusFor={terminalDrawer.statusFor}
              isSettingsOpen={isSettingsOpen}
              onToggleSettings={() => setIsSettingsOpen((v) => !v)}
              onSearch={setConversationSearch}
              officeState={officeState}
              agents={agents}
              onOpenChat={openChat}
              onAgentMenu={(id, x, y) => setAgentMenu({ id, x, y })}
              onClose={sidebar.toggle}
            />
          )}

          {officeRegion}

          {/* The same cards, in the same order, as the phone's bar: every
              main agent, external sessions included. A card with a terminal
              pane is its tab (standalone); any other raises the agent's
              editor terminal where there is one (VS Code) and selects its
              character. */}
          {!(isDebugMode && !terminalAvailable) && (
            <AgentCardBar
              agentIds={cardAgents}
              activeAgentId={
                chatDocked ? chatAgentId : terminalAvailable ? terminalDrawer.shownAgentId : null
              }
              focusedAgentId={focusedAgentId}
              getAppearance={terminalDrawer.getAppearance}
              statusFor={terminalDrawer.statusFor}
              onSelect={handleCardSelect}
              onClose={handleCloseAgent}
              onReorder={officeReadOnly ? undefined : saveCardOrder}
              trailing={
                terminalAvailable && terminalAgentIds.length > 0 ? (
                  <TerminalHideRibbon shown={terminalDrawer.isOpen} onHide={terminalDrawer.close} />
                ) : undefined
              }
            />
          )}

          {/* Fork: the chat, docked where the terminal opens (same width, same handle). */}
          {chatDocked && (
            <div
              className="relative h-full shrink-0 border-l-2 border-border bg-bg"
              style={{ width: terminalDrawer.widthPx }}
            >
              <div
                className="absolute top-0 left-0 bottom-0 z-40 cursor-col-resize hover:bg-accent"
                style={{ width: TERMINAL_DRAWER_RESIZE_HANDLE_PX }}
                onMouseDown={terminalDrawer.onResizeStart}
                title="Drag to resize"
              />
              <ChatWindow
                docked
                agentId={chatAgentId}
                faceOf={agentAvatar}
                teammateFace={teammateAvatar}
                title={chatTitle}
                role={chatCharacter?.role ?? ''}
                nickname={chatCharacter?.nickname ?? ''}
                mentionables={mentionables}
                pendingTool={
                  chatAgentId !== null ? pendingTool(agentTools[chatAgentId]) : undefined
                }
                working={chatWorking}
                activity={chatActivity}
                onShowTerminal={
                  chatTerminalId !== undefined ? () => selectTerminal(chatTerminalId) : undefined
                }
                onClose={() => setChatAgentId(null)}
              />
            </div>
          )}

          {/* Standalone with a terminal: terminalAvailable is only ever true when
              the server reports a working PTY to a tokened session, which VS
              Code's surface never does. In flow as a flex sibling so the office
              region reflows beside it instead of being overlaid. */}
          {terminalAvailable && (
            <TerminalDrawer
              agentIds={terminalAgentIds}
              shownAgentId={terminalDrawer.shownAgentId}
              isOpen={terminalDrawer.isOpen}
              widthPx={terminalDrawer.widthPx}
              onResizeStart={terminalDrawer.onResizeStart}
              onStatusChange={terminalDrawer.onStatusChange}
            />
          )}
        </>
      )}

      {/* Hooks info modal. Top level, beside the other modals: inside the
          office region it would sit in the mobile shell's transformed track,
          and a transformed ancestor is the containing block of position:
          fixed — the modal would size to the 200%-wide track. */}
      <Modal
        isOpen={isHooksInfoOpen}
        onClose={() => setIsHooksInfoOpen(false)}
        title="Instant Detection is ON"
        zIndex={52}
      >
        <div className="text-base text-text px-10" style={{ lineHeight: 1.4 }}>
          <p className="mb-8">Your Pixel Agents office now reacts in real-time:</p>
          <ul className="mb-8 pl-18 list-disc m-0">
            <li className="text-sm mb-2">Permission prompts appear instantly</li>
            <li className="text-sm mb-2">Turn completions detected the moment they happen</li>
            <li className="text-sm mb-2">Sound notifications play immediately</li>
          </ul>
          <p className="mb-12 text-text-muted">
            This works through Claude Code Hooks, small event listeners that notify Pixel Agents
            whenever something happens in your Claude sessions.
          </p>
          <div className="text-center">
            <button
              onClick={() => setIsHooksInfoOpen(false)}
              className="py-4 px-20 text-lg bg-accent text-white border-2 border-accent rounded-none cursor-pointer shadow-pixel"
            >
              Got it
            </button>
          </div>
          <p className="mt-8 text-xs text-text-muted text-center">
            To disable, go to Settings {'>'} Instant Detection
          </p>
        </div>
      </Modal>
      {/* Rendered at the composition root, not inside a launch surface: the
          drawer that opens it lives in BottomToolbar on desktop and
          MobileAgentBar on mobile, and both close as soon as it appears. */}
      <DirectoryModal
        isOpen={directoryEditor.modal.open}
        editing={directoryEditor.modal.editing}
        error={directoryEditor.error}
        suggestions={directorySuggestions}
        areas={areaLabels}
        assignedAreas={directoryEditor.assignedAreas}
        onSubmit={directoryEditor.submit}
        onDelete={directoryEditor.remove}
        onClose={directoryEditor.close}
      />

      <ChatWindow
        agentId={isMobile ? chatAgentId : null}
        faceOf={agentAvatar}
        teammateFace={teammateAvatar}
        title={chatTitle}
        role={chatCharacter?.role ?? ''}
        nickname={chatCharacter?.nickname ?? ''}
        mentionables={mentionables}
        pendingTool={chatAgentId !== null ? pendingTool(agentTools[chatAgentId]) : undefined}
        working={chatWorking}
        activity={chatActivity}
        onShowTerminal={
          chatTerminalId !== undefined
            ? () => {
                selectTerminal(chatTerminalId);
                setChatAgentId(null);
                showMobileTerminal();
              }
            : undefined
        }
        onClose={() => setChatAgentId(null)}
      />

      {agentMenu && menuCharacter && (
        <AgentMenu
          key={`${agentMenu.id}-${agentMenu.x}-${agentMenu.y}`}
          agentId={agentMenu.id}
          x={agentMenu.x}
          y={agentMenu.y}
          palette={menuCharacter.palette}
          nickname={menuCharacter.nickname ?? ''}
          role={menuCharacter.role ?? ''}
          switchFrom={
            isBrowserRuntime &&
            terminalAgentIds.includes(agentMenu.id) &&
            menuCharacter.leadAgentId === undefined
              ? (getOfficeState().agentProviders.get(agentMenu.id) ?? 'claude')
              : undefined
          }
          isTeammate={menuCharacter.leadAgentId !== undefined}
          onOpenChat={() => openChat(agentMenu.id)}
          onClose={() => setAgentMenu(null)}
        />
      )}

      <ChangelogModal
        isOpen={isChangelogOpen}
        onClose={() => setIsChangelogOpen(false)}
        currentVersion={extensionVersion}
      />

      {isMobile && !officeReadOnly && (
        <MobileMenu
          open={menu.open}
          onOpen={menu.show}
          onClose={menu.close}
          officeState={officeState}
          swipeRef={menu.swipe}
          onOpenSettings={() => setIsSettingsOpen(true)}
          showConversations={terminalAvailable}
          onResume={resumeAndFocus}
          onOpenAgent={mobileShell.openAgent}
          statusFor={terminalDrawer.statusFor}
          onSearch={setConversationSearch}
        />
      )}

      {/* Every conversation, searched (the sidebar's search field, "See all"). */}
      <ConversationSearch
        scope={conversationSearch}
        onClose={() => setConversationSearch(null)}
        onResume={(sessionId, directoryPath) => {
          resumeAndFocus(sessionId, directoryPath);
          if (isMobile) menu.close();
        }}
        onOpenAgent={(agentId) => {
          if (isMobile) {
            mobileShell.openAgent(agentId);
            menu.close();
          } else {
            openAgentFromSidebar(agentId);
          }
        }}
        statusFor={terminalDrawer.statusFor}
        roomy={isMobile}
      />

      {isCharactersOpen && !officeReadOnly && (
        <CharactersView phone={isMobile} onClose={closeCharacters} />
      )}

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        isDebugMode={isDebugMode}
        onToggleDebugMode={handleToggleDebugMode}
        alwaysShowOverlay={alwaysShowOverlay}
        onToggleAlwaysShowOverlay={handleToggleAlwaysShowOverlay}
        ghostHeadlessAgents={ghostHeadlessAgents}
        onToggleGhostHeadlessAgents={handleToggleGhostHeadlessAgents}
        externalAssetDirectories={externalAssetDirectories}
        watchAllSessions={watchAllSessions}
        onToggleWatchAllSessions={() => {
          const newVal = !watchAllSessions;
          setWatchAllSessions(newVal);
          transport.send({ type: 'setWatchAllSessions', enabled: newVal });
        }}
        hooksInstalled={claudeHooksInstalled}
        onToggleHooksEnabled={() => {
          // Toggle the DISPLAYED state (actual install), not the preference: when the two disagree — preference on,
          // nothing installed while consent is pending — toggling the preference would turn hooks OFF for a user
          // asking for ON. No optimistic local update either; both backends answer with the truthful hooksStatus this
          // checkbox renders, so it lands correct instead of flickering when an install fails. The providerId is
          // ECHOED from that row (never originated here), so nothing sends until the row has arrived.
          const [rowProviderId] =
            Object.entries(hooksInstalled).find(([id]) => id === 'claude') ?? [];
          if (rowProviderId !== undefined) {
            transport.send({
              type: 'setHooksEnabled',
              providerId: rowProviderId,
              enabled: !claudeHooksInstalled,
            });
          }
        }}
        codexHooksInstalled={hooksInstalled['codex']}
        onToggleCodexHooks={() =>
          // Like the row above: toggles the actual install state (shown only
          // once the server reported Codex's row).
          transport.send({
            type: 'setHooksEnabled',
            providerId: 'codex',
            enabled: hooksInstalled['codex'] !== true,
          })
        }
        showAreas={showAreas}
        onToggleShowAreas={onToggleShowAreas}
        showAreasAvailable={areasAvailable}
        bypassPermissions={bypassPermissions}
        onToggleBypassPermissions={() => {
          const newVal = !bypassPermissions;
          setBypassPermissions(newVal);
          transport.send({ type: 'setBypassPermissions', enabled: newVal });
        }}
        showHostDirectories={showHostDirectories}
        onToggleShowHostDirectories={() => {
          const newVal = !showHostDirectories;
          setShowHostDirectories(newVal);
          transport.send({ type: 'setShowHostDirectories', enabled: newVal });
        }}
        onExportLayout={handleExportLayout}
        onImportLayout={handleImportLayout}
        onOpenOrg={isBrowserRuntime && !officeReadOnly ? () => setOrgWizard('manual') : undefined}
      />

      <OrgWizard
        isOpen={orgWizard !== null}
        org={org?.org}
        auto={orgWizard === 'auto'}
        onClose={() => setOrgWizard(null)}
      />

      {showMigrationNotice && (
        <MigrationNotice onDismiss={() => setMigrationNoticeDismissed(true)} />
      )}
    </div>
  );
}

export default App;
