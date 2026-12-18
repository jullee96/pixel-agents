import { useSyncExternalStore } from 'react';

import { type AgentNotice, agentNotices } from './agentNotices.js';

/** The agents' notices, newest first (fork feature). */
export function useAgentNotices(): readonly AgentNotice[] {
  return useSyncExternalStore(agentNotices.subscribe, agentNotices.snapshot);
}
