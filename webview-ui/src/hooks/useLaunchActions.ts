import { useCallback } from 'react';

import type { LaunchExtras } from '../components/LaunchDrawer.js';
import { resumeConversation } from '../conversations/useConversations.js';
import { getLaunchProvider } from '../launchProvider.js';
import { transport } from '../transport/index.js';
import type { Directory } from './useExtensionMessages.js';

/**
 * Launching an agent and resuming a conversation, from either shell. Both
 * tell the terminal drawer first (`expectLaunch`), so the agent's terminal
 * opens focused once the server announces it.
 */
export function useLaunchActions(expectLaunch: () => void) {
  // palette: the character picked from the roster (absent = the Directory's
  // default characters, else a random pick, server-side).
  const launch = useCallback(
    (directory: Directory, palette?: number, extras?: LaunchExtras) => {
      expectLaunch();
      // providerId: the CLI picked in the launch drawer (Claude Code or Codex).
      transport.send({
        type: 'launchAgent',
        directoryPath: directory.path,
        palette,
        providerId: getLaunchProvider(),
        // Fork: the role and model picked with a roster character ('' = none).
        role: extras?.role || undefined,
        model: extras?.model || undefined,
      });
    },
    [expectLaunch],
  );
  const resume = useCallback(
    (sessionId: string, directoryPath: string) => {
      expectLaunch();
      resumeConversation(sessionId, directoryPath);
    },
    [expectLaunch],
  );
  return { launch, resume };
}
