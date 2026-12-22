/**
 * AUTO-GENERATED FROM core/asyncapi.yaml. DO NOT EDIT MANUALLY.
 *
 * Run `npm run asyncapi:generate` to regenerate.
 *
 * Source of truth: the yaml at core/asyncapi.yaml.
 * Editors and clients in any language can consume the spec directly.
 */

export type ServerMessage =
  | ProviderCapabilities
  | AgentCreated
  | AgentClosed
  | AgentSelected
  | ExistingAgents
  | AgentStatus
  | AgentToolStart
  | AgentToolDone
  | AgentToolsClear
  | AgentToolPermission
  | AgentToolPermissionClear
  | SubagentToolStart
  | SubagentToolDone
  | SubagentClear
  | SubagentToolPermission
  | AgentTeamInfo
  | AgentContextUsage
  | LayoutLoaded
  | FurnitureAssetsLoaded
  | CharacterProfilesLoaded
  | RecentCharactersLoaded
  | CharacterSpritesLoaded
  | PetSpritesLoaded
  | FloorTilesLoaded
  | WallTilesLoaded
  | CarpetTilesLoaded
  | OfficeAccess
  | SettingsLoaded
  | BypassPermissionsUpdated
  | HooksStatus
  | HooksConsentRequest
  | UsageBridgeStatus
  | UsageLimits
  | ExternalAssetDirectoriesUpdated
  | AreaMappingsLoaded
  | CardOrderLoaded
  | DirectoriesLoaded
  | DirectorySaved
  | DirectoryRejected
  | DirectorySuggestions
  | ConversationsLoaded
  | ConversationSearchResults
  | ChatLoaded
  | SlashCommands
  | DailyDigest
  | AgentRole
  | AgentNickname
  | ClaudeAccounts
  | ClaudeLogin
  | AgentModel
  | OrgLoaded
  | AgentFiles
  | AgentLookChanged
  | YoutubeState
  | YoutubePlaylistItems
  | TerminalAvailability
  | TerminalSessionOpened
  | TerminalSessionClosed
  | AgentDiagnostics;

export type ClientMessage =
  | WebviewReady
  | LaunchAgent
  | FocusAgent
  | CloseAgent
  | SaveAgentSeats
  | SaveLayout
  | SaveCharacterProfiles
  | SetSoundEnabled
  | SetLastSeenVersion
  | SetAlwaysShowLabels
  | SetGhostHeadlessAgents
  | SetHooksEnabled
  | HooksConsentResponse
  | SetUsageBridgeEnabled
  | SetHooksInfoShown
  | SetWatchAllSessions
  | ExportLayout
  | ImportLayout
  | ExportFile
  | OpenSessionsFolder
  | AddExternalAssetDirectory
  | RemoveExternalAssetDirectory
  | SaveAreaMappings
  | SaveCardOrder
  | SetShowAreas
  | SetBypassPermissions
  | SetShowHostDirectories
  | SaveDirectory
  | RemoveDirectory
  | RequestDirectorySuggestions
  | RequestConversations
  | SearchConversations
  | ResumeConversation
  | RequestChat
  | SendChat
  | AnswerQuestion
  | RequestSlashCommands
  | RequestDailyDigest
  | AnswerPermission
  | SetAgentRole
  | SetAgentNickname
  | SwitchAgentProvider
  | SetClaudeAccount
  | RequestClaudeAccounts
  | RequestAgentModel
  | SetAgentModel
  | SaveOrg
  | AddClaudeAccount
  | LoginClaudeAccount
  | RenameClaudeAccount
  | SubmitClaudeLoginCode
  | SwitchAgentAccount
  | InterruptAgent
  | RequestAgentFiles
  | SetAgentLook
  | RequestYoutube
  | RequestYoutubePlaylist
  | YoutubeSignOut
  | RequestDiagnostics;

export interface ProviderCapabilities {
  type: 'providerCapabilities';
  readingTools: string[];
  subagentToolNames: string[];
}

export interface AgentCreated {
  type: 'agentCreated';
  id: number;
  directoryName?: string;
  isExternal?: boolean;
  palette?: number;
  repeat?: number;
  seatId?: string;
  providerId?: string;
  sessionIds?: string[];
}

export interface AgentClosed {
  type: 'agentClosed';
  id: number;
}

export interface AgentSelected {
  type: 'agentSelected';
  id: number;
}

export interface ExistingAgents {
  type: 'existingAgents';
  agents: number[];
  agentMeta: Record<string, AgentSeatMeta>;
  directoryNames: Record<string, string>;
  externalAgents: Record<string, boolean>;
}

export interface AgentSeatMeta {
  palette?: number;
  repeat?: number;
  seatId?: string;
  providerId?: string;
  sessionIds?: string[];
}

export interface AgentStatus {
  type: 'agentStatus';
  id: number;
  status: AgentActivityStatus;
  awaitingInput?: boolean;
}

export type AgentActivityStatus = 'active' | 'waiting';

export interface AgentToolStart {
  type: 'agentToolStart';
  id: number;
  toolId: string;
  status: string;
  toolName?: string;
  permissionActive?: boolean;
  runInBackground?: boolean;
  isTeammateSpawn?: boolean;
}

export interface AgentToolDone {
  type: 'agentToolDone';
  id: number;
  toolId: string;
}

export interface AgentToolsClear {
  type: 'agentToolsClear';
  id: number;
}

export interface AgentToolPermission {
  type: 'agentToolPermission';
  id: number;
}

export interface AgentToolPermissionClear {
  type: 'agentToolPermissionClear';
  id: number;
}

export interface SubagentToolStart {
  type: 'subagentToolStart';
  id: number;
  parentToolId: string;
  toolId: string;
  status: string;
}

export interface SubagentToolDone {
  type: 'subagentToolDone';
  id: number;
  parentToolId: string;
  toolId: string;
}

export interface SubagentClear {
  type: 'subagentClear';
  id: number;
  parentToolId: string;
}

export interface SubagentToolPermission {
  type: 'subagentToolPermission';
  id: number;
  parentToolId: string;
}

export interface AgentTeamInfo {
  type: 'agentTeamInfo';
  id: number;
  teamName?: string;
  agentName?: string;
  isTeamLead?: boolean;
  leadAgentId?: number;
  teamUsesTmux?: boolean;
}

export interface AgentContextUsage {
  type: 'agentContextUsage';
  id: number;
  contextTokens: number;
  maxContextTokens: number;
}

export interface LayoutLoaded {
  type: 'layoutLoaded';
  layout: Record<string, any> | null;
  wasReset?: boolean;
}

export interface FurnitureAssetsLoaded {
  type: 'furnitureAssetsLoaded';
  catalog: FurnitureAssetMessage[];
  sprites: Record<string, string[][]>;
}

export interface FurnitureAssetMessage {
  id: string;
  name: string;
  label: string;
  category: string;
  file: string;
  width: number;
  height: number;
  footprintW: number;
  footprintH: number;
  isDesk: boolean;
  canPlaceOnWalls: boolean;
  groupId?: string;
  canPlaceOnSurfaces?: boolean;
  backgroundTiles?: number;
  orientation?: string;
  state?: string;
  mirrorSide?: boolean;
  rotationScheme?: string;
  animationGroup?: string;
  frame?: number;
}

export interface CharacterProfilesLoaded {
  type: 'characterProfilesLoaded';
  profiles: CharacterProfile[];
  agentLooks?: AgentLook[];
  saveId?: string;
  items?: WardrobeItem[];
}

export interface CharacterProfile {
  id?: string;
  name?: string;
  body: string;
  eyeShape?: string;
  eyeRows?: string;
  utop?: string;
  under?: string;
  hair?: string;
  beard?: string;
  top?: string;
  jacket?: string;
  pants?: string;
  shoes?: string;
  full?: string;
  hat?: string;
  necklace?: string;
  lanyard?: string;
  earrings?: string;
  shades?: string;
  hairshades?: string;
  watch?: string;
  colors?: Record<string, CharacterColor>;
  edits?: Record<string, CharacterPixelEdits>;
  v?: number;
}

export interface CharacterColor {
  h: number;
  s: number;
  b: number;
  c: number;
  colorize?: boolean;
  palette?: string;
}

export interface CharacterPixelEdits {
  cells: Record<string, Record<string, string | null>>;
}

export interface AgentLook {
  id: number;
  palette: number;
  repeat: number;
}

export interface WardrobeItem {
  id: string;
  piece: string;
  label: string;
  base: string;
  png: string;
}

export interface RecentCharactersLoaded {
  type: 'recentCharactersLoaded';
  recent: number[];
}

export interface CharacterSpritesLoaded {
  type: 'characterSpritesLoaded';
  characters: CharacterSpriteSet[];
}

export interface CharacterSpriteSet {
  down: string[][][];
  up: string[][][];
  right: string[][][];
}

export interface PetSpritesLoaded {
  type: 'petSpritesLoaded';
  pets: PetSpriteFrameSet[];
  petNames: string[];
}

export interface PetSpriteFrameSet {
  walkDown: string[][][];
  idleDown: string[][][];
  walkUp: string[][][];
  idleUp: string[][][];
  walkRight: string[][][];
}

export interface FloorTilesLoaded {
  type: 'floorTilesLoaded';
  sprites: string[][][];
}

export interface WallTilesLoaded {
  type: 'wallTilesLoaded';
  sets: string[][][][];
}

export interface CarpetTilesLoaded {
  type: 'carpetTilesLoaded';
  sets: string[][][][];
}

export interface OfficeAccess {
  type: 'officeAccess';
  readOnly: boolean;
}

export interface SettingsLoaded {
  type: 'settingsLoaded';
  soundEnabled: boolean;
  lastSeenVersion: string;
  extensionVersion: string;
  watchAllSessions: boolean;
  alwaysShowLabels: boolean;
  ghostHeadlessAgents: boolean;
  hooksEnabled: boolean;
  hooksInfoShown: boolean;
  externalAssetDirectories: string[];
  showAreas: boolean;
  bypassPermissions: boolean;
  showHostDirectories: boolean;
}

export interface BypassPermissionsUpdated {
  type: 'bypassPermissionsUpdated';
  enabled: boolean;
}

export interface HooksStatus {
  type: 'hooksStatus';
  providerId: string;
  installed: boolean;
}

export interface HooksConsentRequest {
  type: 'hooksConsentRequest';
  providerId: string;
  headline: string;
  disclosure: string;
}

export interface UsageBridgeStatus {
  type: 'usageBridgeStatus';
  providerId: string;
  providerName: string;
  installed: boolean;
  disclosure: string;
  error?: string;
}

export interface UsageLimits {
  type: 'usageLimits';
  providerId: string;
  fiveHour?: UsageWindow;
  sevenDay?: UsageWindow;
  modelWeekly?: UsageWindow[];
  spendLimit?: UsageWindow;
  updatedAt?: number;
}

export interface UsageWindow {
  usedPercentage: number;
  resetsAt: number;
  label?: string;
  usedUsd?: number;
  limitUsd?: number;
}

export interface ExternalAssetDirectoriesUpdated {
  type: 'externalAssetDirectoriesUpdated';
  dirs: string[];
}

export interface AreaMappingsLoaded {
  type: 'areaMappingsLoaded';
  mappings: Record<string, string[]>;
}

export interface CardOrderLoaded {
  type: 'cardOrderLoaded';
  order: number[];
}

export interface DirectoriesLoaded {
  type: 'directoriesLoaded';
  directories: Directory[];
}

export interface Directory {
  name: string;
  path: string;
  source: DirectorySource;
  characters?: number[];
  characterOrder?: DirectoryCharacterOrder;
}

export type DirectorySource = 'user' | 'host';

export type DirectoryCharacterOrder = 'priority' | 'random';

export interface DirectorySaved {
  type: 'directorySaved';
  directory: Directory;
}

export interface DirectoryRejected {
  type: 'directoryRejected';
  path: string;
  reason: string;
}

export interface DirectorySuggestions {
  type: 'directorySuggestions';
  paths: string[];
}

export interface ConversationsLoaded {
  type: 'conversationsLoaded';
  directories: DirectoryConversations[];
}

export interface DirectoryConversations {
  name: string;
  path: string;
  conversations: Conversation[];
  more?: boolean;
}

export interface Conversation {
  sessionId: string;
  title: string;
  updatedAt: number;
  palette?: number;
  repeat?: number;
  agentId?: number;
}

export interface ConversationSearchResults {
  type: 'conversationSearchResults';
  query: string;
  directoryPath?: string;
  limit: number;
  results: FoundConversation[];
  more: boolean;
}

export interface FoundConversation {
  directoryPath: string;
  directoryName: string;
  conversation: Conversation;
}

export interface ChatLoaded {
  type: 'chatLoaded';
  agentId: number;
  messages: ChatMessage[];
  send: ChatSendMode;
  blocked: boolean;
  question?: ChatQuestionSet;
  permission?: ChatPermission;
}

export interface ChatMessage {
  role: ChatRole;
  text: string;
  from?: string;
  timestamp?: string;
  tool?: ChatTool;
  fromPid?: number;
  fromAgentId?: number;
}

export type ChatRole = 'user' | 'assistant' | 'peer' | 'tool' | 'thinking' | 'summary';

export interface ChatTool {
  name: string;
  input?: string;
  output?: string;
  isError?: boolean;
}

export type ChatSendMode = 'direct' | 'viaLead' | 'none';

export interface ChatQuestionSet {
  toolUseId: string;
  questions: ChatQuestion[];
}

export interface ChatQuestion {
  question: string;
  header?: string;
  multiSelect: boolean;
  options: ChatQuestionOption[];
}

export interface ChatQuestionOption {
  label: string;
  description?: string;
}

export interface ChatPermission {
  question: string;
  options: string[];
}

export interface SlashCommands {
  type: 'slashCommands';
  agentId: number;
  commands: SlashCommand[];
}

export interface SlashCommand {
  name: string;
  description: string;
  argumentHint?: string;
}

export interface DailyDigest {
  type: 'dailyDigest';
  agents: AgentDay[];
}

export interface AgentDay {
  agentId: number;
  asks: string[];
  files: string[];
  commands: string[];
  report: string;
  tools: number;
  tokens: AnonymousSchema_339;
}

export interface AnonymousSchema_339 {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

export interface AgentRole {
  type: 'agentRole';
  id: number;
  role: string;
}

export interface AgentNickname {
  type: 'agentNickname';
  id: number;
  nickname: string;
}

export interface ClaudeAccounts {
  type: 'claudeAccounts';
  current: string;
  accounts: ClaudeAccount[];
  agents?: Record<string, string>;
}

export interface ClaudeAccount {
  id: string;
  name: string;
  usageKey: string;
  loggedIn: boolean;
  email?: string;
  org?: string;
}

export interface ClaudeLogin {
  type: 'claudeLogin';
  accountId: string;
  state: ClaudeLoginState;
  url?: string;
}

export type ClaudeLoginState = 'waiting' | 'done' | 'failed';

export interface AgentModel {
  type: 'agentModel';
  codexModels?: string[];
  claudeModels?: AnonymousSchema_368[];
  agentId: number;
  model: string;
}

export interface AnonymousSchema_368 {
  id: string;
  name: string;
  main: boolean;
}

export interface OrgLoaded {
  type: 'orgLoaded';
  org?: Org;
  dismissed: boolean;
  seatNames?: Record<string, string>;
}

export interface Org {
  company: string;
  level: OrgLevel;
  teams: OrgTeam[];
}

export type OrgLevel = 'division' | 'team' | 'part' | 'member';

export interface OrgTeam {
  name: string;
  parts: string[];
  archived?: string[];
}

export interface AgentFiles {
  type: 'agentFiles';
  agentId: number;
  root: string;
  files: string[];
}

export interface AgentLookChanged {
  type: 'agentLook';
  id: number;
  palette: number;
  repeat: number;
}

export interface YoutubeState {
  type: 'youtubeState';
  configured: boolean;
  signedIn: boolean;
  playlists: YoutubePlaylist[];
  error?: string;
}

export interface YoutubePlaylist {
  id: string;
  title: string;
  count: number;
}

export interface YoutubePlaylistItems {
  type: 'youtubePlaylistItems';
  playlistId: string;
  videoIds: string[];
  error?: string;
}

export interface TerminalAvailability {
  type: 'terminalAvailability';
  available: boolean;
  reason?: string;
}

export interface TerminalSessionOpened {
  type: 'terminalSessionOpened';
  agentId: number;
}

export interface TerminalSessionClosed {
  type: 'terminalSessionClosed';
  agentId: number;
  exitCode?: number;
}

export interface AgentDiagnostics {
  type: 'agentDiagnostics';
  agents: Record<string, any>[];
}

export interface WebviewReady {
  type: 'webviewReady';
}

export interface LaunchAgent {
  type: 'launchAgent';
  directoryPath?: string;
  providerId?: LaunchProviderId;
  palette?: number;
  nickname?: string;
  role?: string;
  model?: string;
}

export type LaunchProviderId = 'claude' | 'codex';

export interface FocusAgent {
  type: 'focusAgent';
  id: number;
}

export interface CloseAgent {
  type: 'closeAgent';
  id: number;
}

export interface SaveAgentSeats {
  type: 'saveAgentSeats';
  seats: Record<string, SeatAssignment>;
}

export interface SeatAssignment {
  palette: number;
  repeat: number;
  seatId: string | null;
}

export interface SaveLayout {
  type: 'saveLayout';
  layout: Record<string, any>;
}

export interface SaveCharacterProfiles {
  type: 'saveCharacterProfiles';
  profiles: CharacterProfile[];
  saveId: string;
  items?: WardrobeItem[];
}

export interface SetSoundEnabled {
  type: 'setSoundEnabled';
  enabled: boolean;
}

export interface SetLastSeenVersion {
  type: 'setLastSeenVersion';
  version: string;
}

export interface SetAlwaysShowLabels {
  type: 'setAlwaysShowLabels';
  enabled: boolean;
}

export interface SetGhostHeadlessAgents {
  type: 'setGhostHeadlessAgents';
  enabled: boolean;
}

export interface SetHooksEnabled {
  type: 'setHooksEnabled';
  providerId: string;
  enabled: boolean;
}

export interface HooksConsentResponse {
  type: 'hooksConsentResponse';
  providerId: string;
  choice: HooksConsentChoice;
}

export type HooksConsentChoice = 'install' | 'notNow' | 'never';

export interface SetUsageBridgeEnabled {
  type: 'setUsageBridgeEnabled';
  providerId: string;
  enabled: boolean;
}

export interface SetHooksInfoShown {
  type: 'setHooksInfoShown';
}

export interface SetWatchAllSessions {
  type: 'setWatchAllSessions';
  enabled: boolean;
}

export interface ExportLayout {
  type: 'exportLayout';
}

export interface ImportLayout {
  type: 'importLayout';
}

export interface ExportFile {
  type: 'exportFile';
  filename: string;
  dataBase64: string;
}

export interface OpenSessionsFolder {
  type: 'openSessionsFolder';
}

export interface AddExternalAssetDirectory {
  type: 'addExternalAssetDirectory';
  path?: string;
}

export interface RemoveExternalAssetDirectory {
  type: 'removeExternalAssetDirectory';
  path: string;
}

export interface SaveAreaMappings {
  type: 'saveAreaMappings';
  mappings: Record<string, string[]>;
}

export interface SaveCardOrder {
  type: 'saveCardOrder';
  order: number[];
}

export interface SetShowAreas {
  type: 'setShowAreas';
  enabled: boolean;
}

export interface SetBypassPermissions {
  type: 'setBypassPermissions';
  enabled: boolean;
}

export interface SetShowHostDirectories {
  type: 'setShowHostDirectories';
  enabled: boolean;
}

export interface SaveDirectory {
  type: 'saveDirectory';
  name: string;
  path: string;
  previousPath?: string;
  characters?: number[];
  characterOrder?: DirectoryCharacterOrder;
}

export interface RemoveDirectory {
  type: 'removeDirectory';
  path: string;
}

export interface RequestDirectorySuggestions {
  type: 'requestDirectorySuggestions';
}

export interface RequestConversations {
  type: 'requestConversations';
  limits?: ConversationLimit[];
}

export interface ConversationLimit {
  directoryPath: string;
  count: number;
}

export interface SearchConversations {
  type: 'searchConversations';
  query: string;
  directoryPath?: string;
  limit: number;
}

export interface ResumeConversation {
  type: 'resumeConversation';
  model?: string;
  sessionId: string;
  directoryPath: string;
  palette?: number;
  nickname?: string;
  providerId?: string;
}

export interface RequestChat {
  type: 'requestChat';
  agentId: number;
}

export interface SendChat {
  type: 'sendChat';
  agentId: number;
  text: string;
}

export interface AnswerQuestion {
  type: 'answerQuestion';
  agentId: number;
  toolUseId: string;
  answers: ChatAnswer[];
}

export interface ChatAnswer {
  choices: number[];
  other?: string;
}

export interface RequestSlashCommands {
  type: 'requestSlashCommands';
  agentId: number;
}

export interface RequestDailyDigest {
  type: 'requestDailyDigest';
  agentIds: number[];
}

export interface AnswerPermission {
  type: 'answerPermission';
  agentId: number;
  choice: number;
}

export interface SetAgentRole {
  type: 'setAgentRole';
  agentId: number;
  role: string;
  notify: boolean;
}

export interface SetAgentNickname {
  type: 'setAgentNickname';
  agentId: number;
  nickname: string;
}

export interface SwitchAgentProvider {
  type: 'switchAgentProvider';
  agentId: number;
  providerId: LaunchProviderId;
}

export interface SetClaudeAccount {
  type: 'setClaudeAccount';
  accountId: string;
}

export interface RequestClaudeAccounts {
  type: 'requestClaudeAccounts';
}

export interface RequestAgentModel {
  type: 'requestAgentModel';
  agentId: number;
}

export interface SetAgentModel {
  type: 'setAgentModel';
  agentId: number;
  model: string;
}

export interface SaveOrg {
  type: 'saveOrg';
  org?: Org;
}

export interface AddClaudeAccount {
  type: 'addClaudeAccount';
  name: string;
}

export interface LoginClaudeAccount {
  type: 'loginClaudeAccount';
  accountId: string;
}

export interface RenameClaudeAccount {
  type: 'renameClaudeAccount';
  accountId: string;
  name: string;
}

export interface SubmitClaudeLoginCode {
  type: 'submitClaudeLoginCode';
  accountId: string;
  code: string;
}

export interface SwitchAgentAccount {
  type: 'switchAgentAccount';
  agentId: number;
  accountId: string;
}

export interface InterruptAgent {
  type: 'interruptAgent';
  agentId: number;
}

export interface RequestAgentFiles {
  type: 'requestAgentFiles';
  agentId: number;
}

export interface SetAgentLook {
  type: 'setAgentLook';
  agentId: number;
  palette: number;
}

export interface RequestYoutube {
  type: 'requestYoutube';
}

export interface RequestYoutubePlaylist {
  type: 'requestYoutubePlaylist';
  playlistId: string;
}

export interface YoutubeSignOut {
  type: 'youtubeSignOut';
}

export interface RequestDiagnostics {
  type: 'requestDiagnostics';
}
