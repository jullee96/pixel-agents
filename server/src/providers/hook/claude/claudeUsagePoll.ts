/**
 * Fork feature: the account's plan limits straight from Claude Code, the data
 * its /usage screen shows. The status line only carries the 5-hour and weekly
 * windows, and only from terminal sessions; a Team plan also has per-model
 * weekly windows (e.g. "Fable"), which only this answer lists.
 *
 * Asks a short-lived `claude -p` with the SDK control request `get_usage`
 * (marked experimental by Claude Code: the shape may change). No model call,
 * no hooks, no transcript.
 */

import { spawn } from 'child_process';
import * as os from 'os';
import * as path from 'path';

import type { UsageWindow } from '../../../../../core/src/messages.js';
import type { ReportedUsage } from '../../../../../core/src/provider.js';
import { isRecord } from '../../../serverConfig.js';

const REQUEST_ID = 'pixel-agents-usage';
const QUERY_TIMEOUT_MS = 30_000;

/** One `{ utilization, resets_at }` window, or undefined when it says nothing. */
function windowOf(raw: unknown, label?: string): UsageWindow | undefined {
  if (!isRecord(raw)) return undefined;
  const { utilization, resets_at: resetsAt } = raw;
  if (typeof utilization !== 'number' || !Number.isFinite(utilization)) return undefined;
  const resetMs = typeof resetsAt === 'string' ? Date.parse(resetsAt) : NaN;
  if (!Number.isFinite(resetMs)) return undefined;
  return {
    usedPercentage: Math.min(100, Math.max(0, utilization)),
    resetsAt: Math.floor(resetMs / 1000),
    ...(label ? { label } : {}),
  };
}

/** The `get_usage` answer's plan limits, or null when it carries none. */
export function usageFromGetUsage(response: unknown): ReportedUsage | null {
  const limits = isRecord(response) ? response.rate_limits : undefined;
  if (!isRecord(limits)) return null;
  const fiveHour = windowOf(limits.five_hour);
  const sevenDay = windowOf(limits.seven_day);
  const modelWeekly = (Array.isArray(limits.model_scoped) ? limits.model_scoped : [])
    .map((m: unknown) =>
      isRecord(m) && typeof m.display_name === 'string' ? windowOf(m, m.display_name) : undefined,
    )
    .filter((w): w is UsageWindow => w !== undefined);
  if (!fiveHour && !sevenDay && modelWeekly.length === 0) return null;
  return {
    ...(fiveHour ? { fiveHour } : {}),
    ...(sevenDay ? { sevenDay } : {}),
    ...(modelWeekly.length > 0 ? { modelWeekly } : {}),
  };
}

/** Run `claude -p` once and hand back its `get_usage` answer (null on any failure);
 *  `env`: the account's (fork: claudeAccounts.accountEnv). */
export function queryClaudeUsage(env: Record<string, string> = {}): Promise<unknown> {
  return queryClaudeControl({ subtype: 'get_usage', skip_behaviors: true }, os.tmpdir(), env);
}

/** The slash commands Claude Code offers in `cwd` (its built-ins, skills and plugins'),
 *  from the SDK `initialize` answer; [] on any failure. */
export async function queryClaudeCommands(
  cwd: string,
): Promise<Array<{ name: string; description: string; argumentHint?: string }>> {
  const answer = await queryClaudeControl({ subtype: 'initialize' }, cwd);
  const list = isRecord(answer) && Array.isArray(answer.commands) ? answer.commands : [];
  return list.flatMap((c: unknown) =>
    isRecord(c) && typeof c.name === 'string'
      ? [
          {
            name: c.name,
            description: typeof c.description === 'string' ? c.description : '',
            ...(typeof c.argumentHint === 'string' && c.argumentHint
              ? { argumentHint: c.argumentHint }
              : {}),
          },
        ]
      : [],
  );
}

/** Ask a short-lived `claude -p` one SDK control request (in `cwd`); its answer, or null. */
function queryClaudeControl(
  request: Record<string, unknown>,
  cwd = os.tmpdir(),
  env: Record<string, string> = {},
): Promise<unknown> {
  return new Promise((resolve) => {
    const child = spawn(
      'claude',
      [
        '-p',
        '--input-format',
        'stream-json',
        '--output-format',
        'stream-json',
        '--verbose',
        '--no-session-persistence',
        '--settings',
        JSON.stringify({ disableAllHooks: true }),
      ],
      {
        cwd,
        // A desktop launcher's PATH may lack the installer's bin dir.
        env: {
          ...process.env,
          ...env,
          PATH: `${path.join(os.homedir(), '.local', 'bin')}${path.delimiter}${process.env.PATH ?? ''}`,
        },
        stdio: ['pipe', 'pipe', 'ignore'],
      },
    );
    let settled = false;
    const finish = (value: unknown) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      child.kill();
      resolve(value);
    };
    const timer = setTimeout(() => finish(null), QUERY_TIMEOUT_MS);
    let buffer = '';
    child.stdout.on('data', (chunk: Buffer) => {
      buffer += chunk.toString('utf-8');
      let nl: number;
      while ((nl = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, nl);
        buffer = buffer.slice(nl + 1);
        try {
          const msg = JSON.parse(line) as { type?: string; response?: Record<string, unknown> };
          if (msg.type === 'control_response' && msg.response?.request_id === REQUEST_ID) {
            finish(msg.response.subtype === 'success' ? msg.response.response : null);
          }
        } catch {
          // not a JSON line: ignore
        }
      }
    });
    child.on('error', () => finish(null));
    // A CLI that quits before reading (not logged in, broken) closes stdin: the write's
    // EPIPE must not take the server down.
    child.stdin.on('error', () => finish(null));
    child.on('exit', () => finish(null));
    // stdin stays open until the answer comes: closing it ends the session first.
    child.stdin.write(
      `${JSON.stringify({
        type: 'control_request',
        request_id: REQUEST_ID,
        request,
      })}\n`,
    );
  });
}
