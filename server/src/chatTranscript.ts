/**
 * The chat window's view of a transcript (fork feature): the user's prompts
 * and the agent's replies, without tools, thinking or injected context.
 */

import * as fs from 'fs';

import type {
  ChatAnswer,
  ChatMessage,
  ChatQuestion,
  ChatQuestionSet,
} from '../../core/src/messages.js';
import { formatToolStatus as formatCodexToolStatus } from './providers/hook/codex/codex.js';

/** How much of a transcript's end the chat window reads. */
const CHAT_TAIL_BYTES = 4 * 1024 * 1024;
const CHAT_MAX_MESSAGES = 160;
/** How much of a tool's input and result the chat shows. */
const TOOL_IO_MAX_CHARS = 3000;
const CHAT_MAX_TEXT_CHARS = 20000;

/** `<tag …>…</tag>` blocks the harness wraps around what it injects (reminders,
 *  command output, teammate mail): not what the user typed. */
const INJECTED_BLOCK = /<([a-z][a-z0-9_-]*)(?:\s[^>]*)?>[\s\S]*?<\/\1>/g;
/** A Teammate's mail to this agent (agent teams). JSON bodies are idle notices, not words. */
const TEAMMATE_MESSAGE =
  /<teammate-message\s[^>]*teammate_id="([^"]+)"[^>]*>([\s\S]*?)<\/teammate-message>/g;
/** Mail from another Claude Code session (cross-session messaging): its sender's session
 *  name, then its words, up to the closing tag or the harness's own notes after it. */
const CROSS_SESSION_MESSAGE =
  /<cross-session-message\s[^>]*from-name="([^"]+)"[^>]*>([\s\S]*?)(?:<\/cross-session-message>|<artifact-content|$)/g;
/** `<tag/>` markers the harness leaves in what it injects. */
const INJECTED_MARK = /<[a-z][a-z0-9_-]*(?:\s[^>]*)?\/>/g;
/** How the harness opens a turn that only delivers mail from other sessions. */
const MAIL_WRAPPER = 'Another Claude session sent a message';

function clip(text: string): string {
  return text.length > CHAT_MAX_TEXT_CHARS ? text.slice(0, CHAT_MAX_TEXT_CHARS) + '…' : text;
}

function partsText(content: unknown, role: ChatMessage['role']): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content
    .map((part: { type?: string; text?: unknown }) => {
      if (part?.type === 'text' && typeof part.text === 'string') return part.text;
      if (part?.type === 'image' && role === 'user') return '[image]';
      return '';
    })
    .filter(Boolean)
    .join('\n');
}

function clipIo(text: string): string {
  return text.length > TOOL_IO_MAX_CHARS ? text.slice(0, TOOL_IO_MAX_CHARS) + '\n…' : text;
}

/** A tool call's one-line summary (the row's text) and the input worth showing. */
function toolCall(input: unknown): { summary: string; input?: string } {
  const i = (input ?? {}) as Record<string, unknown>;
  const str = (k: string) => (typeof i[k] === 'string' ? (i[k] as string) : '');
  const command = str('command');
  const summary =
    str('description') ||
    str('file_path') ||
    str('pattern') ||
    str('url') ||
    str('query') ||
    command.split('\n')[0] ||
    '';
  if (command) return { summary, input: clipIo(command) };
  const rest = Object.keys(i).length > 0 ? JSON.stringify(i, null, 2) : '';
  return { summary, ...(rest ? { input: clipIo(rest) } : {}) };
}

/** A tool result's text. */
function resultText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content
    .map((p: { type?: string; text?: unknown }) =>
      p?.type === 'text' && typeof p.text === 'string'
        ? p.text
        : p?.type === 'image'
          ? '[image]'
          : '',
    )
    .filter(Boolean)
    .join('\n');
}

/** Text parts of a Codex message or tool output (`input_text`, `output_text`, `text`). */
function codexText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content
    .map((p: { text?: unknown }) => (typeof p?.text === 'string' ? p.text : ''))
    .filter(Boolean)
    .join('\n');
}

/** One Codex rollout record ({ type, payload }) into the chat rows. The
 *  user's words come from its event messages (its response items also hold
 *  the context Codex injects), replies, reasoning summaries and tool calls
 *  from its response items. */
function addCodexRecord(
  rec: Record<string, unknown>,
  out: ChatMessage[],
  tools: Map<string, ChatMessage>,
): void {
  const p = rec.payload as Record<string, unknown> | undefined;
  if (!p || typeof p !== 'object') return;
  const timestamp = typeof rec.timestamp === 'string' ? rec.timestamp : undefined;
  const last = out[out.length - 1];
  if (rec.type === 'event_msg') {
    const item = p.item as { type?: unknown; content?: unknown } | undefined;
    const said =
      p.type === 'user_message' && typeof p.message === 'string'
        ? p.message
        : p.type === 'item_completed' && item?.type === 'UserMessage'
          ? codexText(item.content)
          : '';
    const body = clip(said.trim());
    if (!body || (last?.role === 'user' && last.text === body)) return;
    out.push(timestamp ? { role: 'user', text: body, timestamp } : { role: 'user', text: body });
    return;
  }
  if (rec.type === 'compacted') {
    const said = typeof p.message === 'string' ? p.message.trim() : '';
    if (said) out.push({ role: 'summary', text: clip(said) });
    return;
  }
  if (rec.type !== 'response_item') return;
  const callId = typeof p.call_id === 'string' ? p.call_id : '';
  switch (p.type) {
    case 'message': {
      if (p.role !== 'assistant') return;
      const said = clip(codexText(p.content).trim());
      if (!said) return;
      if (last?.role === 'assistant') last.text += '\n\n' + said;
      else
        out.push(
          timestamp
            ? { role: 'assistant', text: said, timestamp }
            : { role: 'assistant', text: said },
        );
      return;
    }
    case 'reasoning': {
      const said = codexText(p.summary).trim();
      if (said) out.push({ role: 'thinking', text: clip(said) });
      return;
    }
    case 'function_call':
    case 'custom_tool_call':
    case 'local_shell_call': {
      let args: Record<string, unknown> = {};
      if (p.type === 'local_shell_call') {
        args = { command: (p.action as { command?: unknown } | undefined)?.command };
      } else if (p.type === 'custom_tool_call') {
        args = { input: p.input };
      } else if (typeof p.arguments === 'string') {
        try {
          args = JSON.parse(p.arguments) as Record<string, unknown>;
        } catch {
          args = { input: p.arguments };
        }
      }
      const name = typeof p.name === 'string' ? p.name : 'shell';
      const raw = args.cmd ?? args.command ?? args.input;
      const shown = Array.isArray(raw)
        ? raw.map(String).join(' ')
        : typeof raw === 'string'
          ? raw
          : '';
      const input = shown || (Object.keys(args).length > 0 ? JSON.stringify(args, null, 2) : '');
      const row: ChatMessage = {
        role: 'tool',
        text: formatCodexToolStatus(name, args),
        tool: { name, ...(input ? { input: clipIo(input) } : {}) },
      };
      out.push(row);
      if (callId) tools.set(callId, row);
      return;
    }
    case 'function_call_output':
    case 'custom_tool_call_output': {
      const row = tools.get(callId);
      const result = codexText(p.output).trim();
      if (row?.tool && result) row.tool.output = clipIo(result);
      return;
    }
  }
}

/** The chat messages in JSONL `text`, oldest first, the newest `limit` of them:
 *  prompts, replies, thinking and tool calls (with their results) in turn order.
 *  Consecutive reply text with nothing between is joined into one message.
 *  Reads Claude Code transcripts and Codex rollouts ({ type, payload }) alike. */
export function chatMessagesFromJsonl(
  text: string,
  limit = CHAT_MAX_MESSAGES,
  /** A teammate's own transcript, where every record is marked sidechain (fork). */
  keepSidechain = false,
): ChatMessage[] {
  const out: ChatMessage[] = [];
  const tools = new Map<string, ChatMessage>();
  for (const line of text.split('\n')) {
    let rec: Record<string, unknown>;
    try {
      rec = JSON.parse(line) as Record<string, unknown>;
    } catch {
      continue;
    }
    if ('payload' in rec) {
      addCodexRecord(rec, out, tools);
      continue;
    }
    const role = rec.type;
    // Mail from another session (a part lead) comes as a meta record that names its sender.
    const origin = rec.origin as
      { kind?: unknown; name?: unknown; body?: unknown; verifiedPeerPid?: unknown } | undefined;
    if (
      role === 'user' &&
      (!rec.isSidechain || keepSidechain) &&
      origin?.kind === 'peer' &&
      typeof origin.body === 'string'
    ) {
      const words = origin.body.split('<artifact-content')[0].trim();
      if (words) {
        const from = typeof origin.name === 'string' ? origin.name : undefined;
        const ts = typeof rec.timestamp === 'string' ? rec.timestamp : undefined;
        const pid = Number.isInteger(origin.verifiedPeerPid)
          ? (origin.verifiedPeerPid as number)
          : undefined;
        out.push({
          role: 'peer',
          ...(from ? { from } : {}),
          text: clip(words),
          ...(ts ? { timestamp: ts } : {}),
          ...(pid ? { fromPid: pid } : {}),
        });
      }
      continue;
    }
    if (
      (role !== 'user' && role !== 'assistant') ||
      (rec.isSidechain && !keepSidechain) ||
      rec.isMeta
    ) {
      continue;
    }
    // The summary Claude Code leaves when the context fills: the agent's, not the user's words.
    if (rec.isCompactSummary === true) {
      const said = partsText((rec.message as { content?: unknown } | undefined)?.content, 'user')
        .replace(INJECTED_MARK, '')
        .trim();
      if (said) out.push({ role: 'summary', text: clip(said) });
      continue;
    }
    const message = rec.message as { content?: unknown } | undefined;
    const timestamp = typeof rec.timestamp === 'string' ? rec.timestamp : undefined;
    const parts = Array.isArray(message?.content)
      ? (message.content as Array<Record<string, unknown>>)
      : [];
    if (role === 'assistant') {
      for (const part of parts) {
        if (part?.type === 'text' && typeof part.text === 'string') {
          const said = clip(part.text.trim());
          if (!said) continue;
          const last = out[out.length - 1];
          if (last?.role === 'assistant') last.text += '\n\n' + said;
          else out.push(timestamp ? { role, text: said, timestamp } : { role, text: said });
        } else if (
          part?.type === 'thinking' &&
          typeof part.thinking === 'string' &&
          part.thinking.trim()
        ) {
          out.push({ role: 'thinking', text: clip(part.thinking.trim()) });
        } else if (part?.type === 'tool_use' && typeof part.name === 'string') {
          const call = toolCall(part.input);
          const row: ChatMessage = {
            role: 'tool',
            text: call.summary,
            tool: { name: part.name, ...(call.input ? { input: call.input } : {}) },
          };
          out.push(row);
          if (typeof part.id === 'string') tools.set(part.id, row);
        }
      }
      continue;
    }
    for (const part of parts) {
      if (part?.type !== 'tool_result' || typeof part.tool_use_id !== 'string') continue;
      const row = tools.get(part.tool_use_id);
      if (!row?.tool) continue;
      const result = resultText(part.content).trim();
      if (result) row.tool.output = clipIo(result);
      if (part.is_error === true) row.tool.isError = true;
    }
    let body = partsText(message?.content, role);
    for (const re of [TEAMMATE_MESSAGE, CROSS_SESSION_MESSAGE]) {
      for (const [, from, said] of body.matchAll(re)) {
        const words = said.trim();
        if (words && !words.startsWith('{')) out.push({ role: 'peer', from, text: clip(words) });
      }
    }
    // The rest of a mail delivery is the harness's own note around it.
    if (body.trimStart().startsWith(MAIL_WRAPPER)) continue;
    body = body.replace(INJECTED_BLOCK, '').replace(INJECTED_MARK, '');
    body = clip(body.trim());
    if (!body) continue;
    out.push(timestamp ? { role, text: body, timestamp } : { role, text: body });
  }
  return out.slice(-limit);
}

/**
 * The approval prompt on a terminal screen (fork feature), from the terminal's recent
 * output: its question ("Do you want to proceed?") and numbered choices, or null when no
 * such prompt is the last thing drawn. Cursor moves stand in for spaces and line breaks in
 * a TUI's output, so they are turned back into them before reading.
 */
export function permissionPromptFrom(
  output: string,
): { question: string; options: string[] } | null {
  const text = output
    .slice(-12_000)
    .replace(/\x1b\[(\d*)C/g, (_m, n: string) => ' '.repeat(Math.min(Number(n) || 1, 40)))
    .replace(/\x1b\[\d*(;\d*)?[ABEFGHf]/g, '\n')
    .replace(/\x1b\][^\x07\x1b]*(\x07|\x1b\\)/g, '')
    .replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '')
    .replace(/\x1b[()][0-9A-Za-z]|\x1b[=>78]/g, '')
    .replace(/\r/g, '\n');
  const asks = [...text.matchAll(/(Do you want[^?\n]*\?|Would you like[^?\n]*\?)/g)];
  const last = asks.at(-1);
  if (!last) return null;
  const after = text.slice(last.index + last[0].length);
  // The prompt must be the newest thing on screen: no fresh input box after it.
  if (/\n\s*>\s*$|esc to interrupt/.test(after)) return null;
  const options: string[] = [];
  for (const m of after.matchAll(/(?:^|[\s❯›])([1-9])\.\s+([^\n]+)/g)) {
    const n = Number(m[1]);
    if (n !== options.length + 1) continue;
    options.push(m[2].replace(/\s+/g, ' ').trim());
    if (options.length === 5) break;
  }
  if (options.length < 2) return null;
  return { question: last[0].replace(/\s+/g, ' ').trim(), options };
}

/** The folder a session runs in, from the first transcript record that names it. */
export function transcriptCwd(jsonlFile: string): string | undefined {
  try {
    const fd = fs.openSync(jsonlFile, 'r');
    try {
      const buf = Buffer.alloc(64 * 1024);
      const n = fs.readSync(fd, buf, 0, buf.length, 0);
      for (const line of buf.toString('utf8', 0, n).split('\n')) {
        if (!line.includes('"cwd"')) continue;
        try {
          const cwd = (JSON.parse(line) as { cwd?: unknown }).cwd;
          if (typeof cwd === 'string' && cwd) return cwd;
        } catch {
          // a line cut by the read's end
        }
      }
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    // unreadable transcript
  }
  return undefined;
}

/** The session a running Claude Code process resumed (its `--resume` argument), read
 *  from /proc; undefined off Linux, for a fresh session, or once the process is gone. */
export function sessionIdOfPid(pid: number): string | undefined {
  try {
    const args = fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8').split('\0');
    for (const [i, arg] of args.entries()) {
      if (arg.startsWith('--resume=')) return arg.slice('--resume='.length);
      if (arg === '--resume' || arg === '-r') return args[i + 1];
    }
  } catch {
    // not Linux, or the process ended
  }
  return undefined;
}

/** The newest AskUserQuestion call in JSONL `text` that has no answer yet, or null. */
export function pendingQuestionFromJsonl(
  text: string,
  keepSidechain = false,
): ChatQuestionSet | null {
  const asked = new Map<string, ChatQuestion[]>();
  const answered = new Set<string>();
  let last: string | null = null;
  for (const line of text.split('\n')) {
    if (!line.includes('AskUserQuestion') && !line.includes('tool_result')) continue;
    let rec: { type?: unknown; isSidechain?: unknown; message?: { content?: unknown } };
    try {
      rec = JSON.parse(line) as typeof rec;
    } catch {
      continue;
    }
    if ((rec.isSidechain && !keepSidechain) || !Array.isArray(rec.message?.content)) continue;
    for (const part of rec.message.content as Array<Record<string, unknown>>) {
      if (rec.type === 'assistant' && part.type === 'tool_use' && part.name === 'AskUserQuestion') {
        const questions = questionsOf(
          (part.input as { questions?: unknown } | undefined)?.questions,
        );
        if (typeof part.id === 'string' && questions) {
          asked.set(part.id, questions);
          last = part.id;
        }
      } else if (part.type === 'tool_result' && typeof part.tool_use_id === 'string') {
        answered.add(part.tool_use_id);
      }
    }
  }
  if (!last || answered.has(last)) return null;
  return { toolUseId: last, questions: asked.get(last)! };
}

function questionsOf(raw: unknown): ChatQuestion[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const out: ChatQuestion[] = [];
  for (const q of raw as Array<Record<string, unknown>>) {
    if (typeof q?.question !== 'string' || !Array.isArray(q.options)) return null;
    const options = (q.options as Array<Record<string, unknown>>)
      .filter((o) => typeof o?.label === 'string')
      .map((o) => ({
        label: o.label as string,
        ...(typeof o.description === 'string' ? { description: o.description } : {}),
      }));
    out.push({
      question: q.question,
      ...(typeof q.header === 'string' ? { header: q.header } : {}),
      multiSelect: q.multiSelect === true,
      options,
    });
  }
  return out;
}

/** Right arrow: the picker's next question (or its review page). */
const KEY_NEXT = '\x1b[C';

/**
 * The keys that answer Claude Code's AskUserQuestion picker, or null when the
 * answers don't fit the questions. Learned from the picker itself (2.1.326):
 * a digit picks that option, and on a single-choice question moves on; the
 * row after the options ("Type something.") takes the user's own words, ended
 * by Enter; a multi-choice question toggles with digits and moves on with →;
 * with more than one question, or any multi-choice one, a review page follows,
 * where Enter submits. Fork: of several questions, one with no answer is passed
 * with → (the review warns it is unanswered and submits the rest); at least one
 * must be answered.
 */
export function questionKeys(questions: ChatQuestion[], answers: unknown): string[] | null {
  if (!Array.isArray(answers) || answers.length !== questions.length) return null;
  const keys: string[] = [];
  let answered = 0;
  for (const [i, q] of questions.entries()) {
    const a = answers[i] as Partial<ChatAnswer> | null;
    const choices = Array.isArray(a?.choices) ? a.choices : [];
    if (!choices.every((c) => Number.isInteger(c) && c >= 0 && c < q.options.length)) return null;
    const other = typeof a?.other === 'string' ? a.other.replace(/\s+/g, ' ').trim() : '';
    if (q.multiSelect) {
      for (const c of new Set(choices)) keys.push(String(c + 1));
      keys.push(KEY_NEXT);
      if (choices.length > 0) answered++;
    } else if (other) {
      keys.push(String(q.options.length + 1), other, '\r');
      answered++;
    } else if (choices.length === 1) {
      keys.push(String(choices[0] + 1));
      answered++;
    } else if (choices.length === 0 && questions.length > 1) {
      keys.push(KEY_NEXT);
    } else {
      return null;
    }
  }
  if (answered === 0) return null;
  if (questions.length > 1 || questions.some((q) => q.multiSelect)) keys.push('\r');
  return keys;
}

/** The pause between the picker's keys, so its UI reads each one. */
export const QUESTION_KEY_GAP_MS = 150;

/** The chat view of a transcript file: its messages and any unanswered question. */
export function readChat(jsonlFile: string): {
  messages: ChatMessage[];
  question: ChatQuestionSet | null;
} {
  const text = readTail(jsonlFile);
  const teammate = isTeammateTranscript(jsonlFile);
  return {
    messages: chatMessagesFromJsonl(text, CHAT_MAX_MESSAGES, teammate),
    question: pendingQuestionFromJsonl(text, teammate),
  };
}

/** A teammate's (or sub-agent's) own transcript, under its lead's `subagents/` folder:
 *  every record in it is marked sidechain. */
export function isTeammateTranscript(jsonlFile: string): boolean {
  return /[\\/]subagents[\\/][^\\/]+\.jsonl$/.test(jsonlFile);
}

function readTail(jsonlFile: string): string {
  try {
    const fd = fs.openSync(jsonlFile, 'r');
    try {
      const size = fs.fstatSync(fd).size;
      const start = Math.max(0, size - CHAT_TAIL_BYTES);
      const buf = Buffer.alloc(size - start);
      fs.readSync(fd, buf, 0, buf.length, start);
      let text = buf.toString('utf8');
      // A read that starts mid-file starts mid-line: drop the fragment.
      if (start > 0) text = text.slice(text.indexOf('\n') + 1);
      return text;
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return '';
  }
}

/**
 * The bytes that type `text` into a Claude Code prompt. Multi-line text goes
 * in as a bracketed paste so its newlines don't submit early; the submitting
 * Enter is sent separately, after a beat (chatSubmitDelayMs), so the TUI reads
 * it as a key press rather than part of the typed text.
 *
 * ponytail: assumes the CLI turned bracketed paste on (Claude Code does);
 * check the PTY mirror's mode if another CLI gets a chat window.
 */
export function chatInputBytes(text: string): string {
  const clean = text.replace(/\r\n?/g, '\n').trim();
  return clean.includes('\n') ? `\x1b[200~${clean}\x1b[201~` : clean;
}

export const CHAT_SUBMIT_DELAY_MS = 80;
