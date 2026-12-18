import type { LaunchProviderId } from '../../core/src/messages.js';

/** Which coding agent the + launches (standalone): Claude Code or Codex,
 *  remembered per browser. */
const STORAGE_KEY = 'pixel-agents.launchProvider';

function stored(): LaunchProviderId {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'codex' ? 'codex' : 'claude';
  } catch {
    return 'claude';
  }
}

let current: LaunchProviderId = stored();

export function getLaunchProvider(): LaunchProviderId {
  return current;
}

export function setLaunchProvider(id: LaunchProviderId): void {
  current = id;
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // Not remembered (private mode): this page keeps it.
  }
}
