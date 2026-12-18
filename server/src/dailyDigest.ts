/**
 * An agent's day from its transcript (fork feature: each part's board of the day): what it
 * was asked, the files it changed, what it ran, its last report, its tool calls and the
 * tokens it spent. Only today's records (local time) count.
 */

import * as fs from 'fs';
import * as path from 'path';

import { isTeammateTranscript } from './chatTranscript.js';

export interface AgentDay {
  asks: string[];
  files: string[];
  commands: string[];
  report: string;
  tools: number;
  tokens: { input: number; output: number; cacheRead: number; cacheWrite: number };
}

const KEEP = { asks: 4, files: 8, commands: 5 };
const LINE_CHARS = 140;
/** Harness blocks and markers around what a user record carries. */
const INJECTED = /<([a-z][a-z0-9_-]*)(?:\s[^>]*)?>[\s\S]*?<\/\1>|<[a-z][a-z0-9_-]*(?:\s[^>]*)?\/>/g;
const TEAMMATE_MESSAGE = /<teammate-message\s[^>]*>([\s\S]*?)<\/teammate-message>/;

function firstLine(text: string): string {
  const line = text.trim().split('\n')[0] ?? '';
  return line.length > LINE_CHARS ? line.slice(0, LINE_CHARS) + '…' : line;
}

function isToday(ts: unknown, now: Date): boolean {
  if (typeof ts !== 'string') return false;
  const d = new Date(ts);
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

/** The day in JSONL `text` (one transcript, or several joined). */
export function dayFromJsonl(
  text: string,
  now: Date = new Date(),
  keepSidechain = false,
): AgentDay {
  const asks: string[] = [];
  const files: string[] = [];
  const commands: string[] = [];
  let report = '';
  let tools = 0;
  const tokens = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  const counted = new Set<string>();
  let previous = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  for (const line of text.split('\n')) {
    let rec: Record<string, unknown>;
    try {
      rec = JSON.parse(line) as Record<string, unknown>;
    } catch {
      continue;
    }
    if (!rec || (rec.isSidechain && !keepSidechain)) continue;
    const today = isToday(rec.timestamp, now);
    const payload = rec.payload as
      | {
          type?: string;
          message?: unknown;
          info?: { total_token_usage?: Record<string, unknown> };
        }
      | undefined;
    if (rec.type === 'event_msg' && payload?.type === 'token_count') {
      // Codex emits cumulative snapshots, sometimes repeatedly. Keep yesterday's
      // last snapshot as the baseline and handle a fresh counter after a reset.
      const u = payload.info?.total_token_usage;
      if (
        !u ||
        typeof u.input_tokens !== 'number' ||
        typeof u.output_tokens !== 'number' ||
        typeof rec.timestamp !== 'string' ||
        !Number.isFinite(Date.parse(rec.timestamp))
      )
        continue;
      const current = {
        input: u.input_tokens,
        output: u.output_tokens,
        cacheRead: typeof u.cached_input_tokens === 'number' ? u.cached_input_tokens : 0,
        cacheWrite: typeof u.cache_write_input_tokens === 'number' ? u.cache_write_input_tokens : 0,
      };
      if (today) {
        const reset = current.input < previous.input || current.output < previous.output;
        const delta = (k: keyof typeof current) =>
          Math.max(0, current[k] - (reset ? 0 : previous[k]));
        // Codex includes cached tokens in input and reasoning in output.
        tokens.input += Math.max(0, delta('input') - delta('cacheRead') - delta('cacheWrite'));
        tokens.output += delta('output');
        tokens.cacheRead += delta('cacheRead');
        tokens.cacheWrite += delta('cacheWrite');
      }
      previous = current;
      continue;
    }
    if (!today) continue;
    if (rec.type === 'response_item') {
      if (payload?.type === 'function_call' || payload?.type === 'custom_tool_call') tools++;
      continue;
    }
    if (rec.type === 'event_msg' && typeof payload?.message === 'string') {
      if (payload.type === 'user_message') asks.push(firstLine(payload.message));
      if (payload.type === 'agent_message') report = firstLine(payload.message);
      continue;
    }
    const message = rec.message as
      { id?: unknown; content?: unknown; usage?: Record<string, unknown> } | undefined;
    const parts = Array.isArray(message?.content)
      ? (message.content as Array<Record<string, unknown>>)
      : typeof message?.content === 'string'
        ? [{ type: 'text', text: message.content }]
        : [];
    if (rec.type === 'user' && !rec.isMeta && !rec.isCompactSummary) {
      for (const p of parts) {
        if (p?.type !== 'text' || typeof p.text !== 'string') continue;
        const mail = TEAMMATE_MESSAGE.exec(p.text);
        const said = (mail ? mail[1] : p.text).replace(INJECTED, '').trim();
        if (said && !said.startsWith('{')) asks.push(firstLine(said));
      }
    } else if (rec.type === 'assistant') {
      // A reply is written once per content block, each with the same usage: count it once.
      const id = typeof message?.id === 'string' ? message.id : undefined;
      if (message?.usage && (!id || !counted.has(id))) {
        if (id) counted.add(id);
        const u = message.usage;
        const n = (k: string) => (typeof u[k] === 'number' ? (u[k] as number) : 0);
        tokens.input += n('input_tokens');
        tokens.output += n('output_tokens');
        tokens.cacheRead += n('cache_read_input_tokens');
        tokens.cacheWrite += n('cache_creation_input_tokens');
      }
      for (const p of parts) {
        if (p?.type === 'tool_use') {
          tools++;
          const input = (p.input ?? {}) as Record<string, unknown>;
          if ((p.name === 'Edit' || p.name === 'Write') && typeof input.file_path === 'string') {
            files.push(path.basename(input.file_path));
          }
          if (p.name === 'Bash' && typeof input.description === 'string')
            commands.push(firstLine(input.description));
        } else if (p?.type === 'text' && typeof p.text === 'string' && p.text.trim()) {
          report = firstLine(p.text);
        }
      }
    }
  }
  const lastUnique = (xs: string[], n: number) => [...new Set(xs)].slice(-n);
  return {
    asks: lastUnique(asks, KEEP.asks),
    files: lastUnique(files, KEEP.files),
    commands: lastUnique(commands, KEEP.commands),
    report,
    tools,
    tokens,
  };
}

/** A teammate's transcript name: its earlier transcripts of the day count too (a lead
 *  that re-spawned its team leaves them behind). */
const TEAMMATE_FILE = /^(agent-a.+)-[0-9a-f]+\.jsonl$/;

/** An agent's day from its transcript file (and, for a teammate, its siblings of today). */
export function readAgentDay(jsonlFile: string, now: Date = new Date()): AgentDay {
  const files = [jsonlFile];
  const m = TEAMMATE_FILE.exec(path.basename(jsonlFile));
  if (m) {
    const dir = path.dirname(jsonlFile);
    try {
      for (const f of fs.readdirSync(dir)) {
        const full = path.join(dir, f);
        if (full === jsonlFile || !f.startsWith(m[1] + '-') || !f.endsWith('.jsonl')) continue;
        if (isToday(fs.statSync(full).mtime.toISOString(), now)) files.push(full);
      }
    } catch {
      // the folder went away
    }
  }
  const text = files
    .map((f) => {
      try {
        return fs.readFileSync(f, 'utf8');
      } catch {
        return '';
      }
    })
    .join('\n');
  return dayFromJsonl(text, now, isTeammateTranscript(jsonlFile));
}
