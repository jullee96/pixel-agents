/**
 * Provider registry: re-exports all bundled providers.
 *
 * Adding a new CLI provider:
 *   1. Create `server/src/providers/hook/<cli>/<cli>.ts` implementing HookProvider.
 *      (File-based and stream-based provider types will land when the first such
 *       provider ships.)
 *   2. Add an export line below.
 *
 * The adapter (VS Code extension, standalone CLI, etc.) imports from here rather
 * than reaching into each provider directory directly.
 */

import * as fs from 'fs';

import type { HookProvider } from '../../../core/src/provider.js';
import { claudeProvider } from './hook/claude/claude.js';
import { codexProvider } from './hook/codex/codex.js';
import { codexHome } from './hook/codex/codexHooks.js';

export { claudeProvider, codexProvider };
export { copyHookScript } from './hook/claude/claudeHookInstaller.js';

/** Every bundled hook provider, in registration order. The consent gate loops
 *  over this at the webviewReady handshake (one ask per provider that needs
 *  one) and `hooksConsentResponse` resolves its provider id against it.
 *  Codex only where it is installed ($CODEX_HOME exists at startup): nobody
 *  else is asked about hooks for a CLI they don't have. */
export const hookProviders: readonly HookProvider[] = codexInstalled()
  ? [claudeProvider, codexProvider]
  : [claudeProvider];

function codexInstalled(): boolean {
  try {
    return fs.existsSync(codexHome());
  } catch {
    return false; // no home directory to look in
  }
}

/** The providers the office can launch, by the id a launch names (absent or
 *  unknown = Claude). */
export function launchProviderById(id: unknown): HookProvider {
  return id === codexProvider.id ? codexProvider : claudeProvider;
}

/** Resolve a wire-supplied provider id, or undefined for an unknown one —
 *  the caller writes nothing on undefined (fail-closed, like a junk choice). */
export function hookProviderById(id: unknown): HookProvider | undefined {
  return typeof id === 'string' ? hookProviders.find((p) => p.id === id) : undefined;
}
