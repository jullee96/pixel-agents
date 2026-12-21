import type { ReactElement } from 'react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import type {
  ChatLoaded,
  ChatMessage,
  ChatQuestionSet,
  SlashCommand,
} from '../../../core/src/messages.js';
import { useCast } from '../characters/castStore.js';
import { characterLabel } from '../characters/profiles.js';
import { translateKo } from '../i18n/ko.js';
import { isKoreanMode } from '../i18n/koreanMode.js';
import { writeClipboardText } from '../terminal/clipboard.js';
import { transport } from '../transport/index.js';
import { CharacterMugShot } from './CharacterMugShot.js';
import { openDoc } from './docView.js';
import { FileViewer } from './FileViewer.js';
import { Markdown } from './Markdown.js';

/** How often an open chat window re-reads the agent's transcript. */
const CHAT_POLL_MS = 2000;
/** Within this many px of the bottom, new messages keep the list scrolled down. */
const STICK_TO_BOTTOM_PX = 80;

/** Who said something, as the office draws them (fork feature: messenger-style faces). */
export interface ChatAvatar {
  palette: number;
  repeat: number;
  name: string;
}

/** Someone the "@" menu can address (fork feature): another agent in the office. */
export interface Mentionable {
  id: number;
  name: string;
  sub: string;
  palette: number;
  repeat: number;
}

/** One line of the box's menu: a slash command, an agent, or a file. */
interface MenuEntry {
  key: string;
  label: string;
  hint?: string;
  desc?: string;
  face?: { palette: number; repeat: number };
  pick: () => void;
}

interface ChatWindowProps {
  /** The agent whose chat is open; null = closed. */
  agentId: number | null;
  /** An agent's face, beside its replies. */
  faceOf?: (agentId: number) => ChatAvatar | undefined;
  /** A Teammate's (or part lead's) face by its teammate name, beside its mail. */
  teammateFace?: (name: string, agentId: number) => ChatAvatar | undefined;
  title: string;
  /** The agent's role when the window opened ('' = none). */
  role: string;
  /** Fork: the agent's nickname when the window opened ('' = none: the title shows). */
  nickname: string;
  /** Fork: the other agents the "@" menu offers, its own team first. */
  mentionables?: () => Mentionable[];
  /** What the agent holds for permission, when its tools say. */
  pendingTool?: string;
  /** Fork: the agent's turn is running (its card's dot is blue): the list ends with a
   *  spinning "thinking" row, like Claude Code's own spinner. */
  working?: boolean;
  /** Fork: what it is doing right now, when a tool says (the office bubble's text). */
  activity?: string;
  /** Fork: shown in the side panel where the terminal opens, not as a popup. */
  docked?: boolean;
  /** Switch the panel to the agent's terminal (when it has one). */
  onShowTerminal?: () => void;
  onClose: () => void;
}

/** The window's words. It is never run through 한국어 mode (agents' words live in it),
 *  so it reads 한국어 mode's dictionary itself. */
const KOREAN = isKoreanMode();
function tr(text: string): string {
  return (KOREAN && translateKo(text)) || text;
}

function hintFor(chat: ChatLoaded | null): string {
  if (!chat) return 'Loading…';
  if (chat.send === 'none') return 'Read only: this agent has no terminal in the office';
  if (chat.blocked) return 'Answer the permission prompt in the terminal first';
  if (chat.send === 'viaLead') return 'Sent through the team lead';
  return 'Enter to send, Shift+Enter for a new line · paste or drop files to attach';
}

/** "11:34 AM" (in the viewer's own locale), or '' without a time. */
function clock(timestamp: string | undefined): string {
  if (!timestamp) return '';
  const d = new Date(timestamp);
  return Number.isNaN(d.getTime())
    ? ''
    : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

/** `text` as a Markdown quote, ready for a reply under it. */
function quoted(text: string): string {
  return (
    text
      .trim()
      .split('\n')
      .map((l) => `> ${l}`)
      .join('\n') + '\n\n'
  );
}

/** Hand a file to the server (fork feature); its saved path, or null on failure. */
async function uploadFile(file: File): Promise<string | null> {
  const token = new URLSearchParams(location.search).get('token') ?? '';
  const name = file.name || `pasted.${file.type.split('/')[1] || 'bin'}`;
  try {
    const res = await fetch(
      `/api/chat/upload?token=${encodeURIComponent(token)}&name=${encodeURIComponent(name)}`,
      { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: file },
    );
    return res.ok ? ((await res.json()) as { path: string }).path : null;
  } catch {
    return null;
  }
}

/** Claude Code's spinner glyphs, there and back (fork). */
const SPINNER = ['·', '✢', '✳', '✶', '✻', '✽', '✻', '✶', '✳', '✢'];
const SPINNER_MS = 120;

/** Fork: the timeline's last row while the agent works: a spinning star, what it is
 *  doing (or "Thinking…"), and for how long since this row appeared. */
function WorkingRow({ activity }: { activity?: string }) {
  const [reduce] = useState(
    () =>
      typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const id = setInterval(() => setElapsed(Date.now() - start), reduce ? 1000 : SPINNER_MS);
    return () => clearInterval(id);
  }, [reduce]);
  const glyph = reduce ? '✻' : SPINNER[Math.floor(elapsed / SPINNER_MS) % SPINNER.length];
  return (
    <div className="vsc-row vsc-working" role="status">
      <span className="vsc-spin" aria-hidden>
        {glyph}
      </span>
      <span className="vsc-working-text">{activity ? tr(activity) : tr('Thinking…')}</span>
      <span className="vsc-working-time">{Math.floor(elapsed / 1000)}s</span>
    </div>
  );
}

/** The selected text inside `el`, if the selection is there. */
function selectionIn(el: HTMLElement | null): string {
  const sel = window.getSelection();
  if (!el || !sel || sel.isCollapsed || !el.contains(sel.anchorNode)) return '';
  return sel.toString();
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="vsc-act"
      onClick={(e) => {
        e.stopPropagation();
        void writeClipboardText(text).then((ok) => {
          setCopied(ok);
          setTimeout(() => setCopied(false), 1200);
        });
      }}
    >
      {tr(copied ? 'Copied' : 'Copy')}
    </button>
  );
}

/** Quote / Copy, shown while the message is hovered. */
function Actions({
  text,
  bodyRef,
  onQuote,
}: {
  text: string;
  bodyRef: React.RefObject<HTMLDivElement | null>;
  onQuote: (t: string) => void;
}) {
  return (
    <div className="vsc-acts">
      <button
        type="button"
        className="vsc-act"
        onClick={() => onQuote(selectionIn(bodyRef.current) || text)}
      >
        {tr('Quote')}
      </button>
      <CopyButton text={text} />
    </div>
  );
}

/** A file the chat window uploaded, as its message carries it: a path in the uploads folder. */
const UPLOAD_PATH = /^\/\S*\/\.pixel-agents\/uploads\/([^/\s]+)$/;
const IMAGE_FILE = /\.(png|jpe?g|gif|webp)$/i;

/** An uploaded file's address on this server (the token rides along, like the office's). */
function uploadUrl(name: string): string {
  const token = new URLSearchParams(location.search).get('token') ?? '';
  return `/api/chat/uploads/${encodeURIComponent(name)}?token=${encodeURIComponent(token)}`;
}

/** The user's words, its uploads shown as thumbnails (images) or file chips. */
function UserBody({ text }: { text: string }) {
  const files: string[] = [];
  const words: string[] = [];
  for (const line of text.split('\n')) {
    const m = UPLOAD_PATH.exec(line.trim());
    if (m) files.push(m[1]);
    else words.push(line);
  }
  return (
    <>
      {words.join('\n').trim()}
      {files.length > 0 && (
        <div className="vsc-files">
          {files.map((name) =>
            IMAGE_FILE.test(name) ? (
              <a key={name} href={uploadUrl(name)} target="_blank" rel="noreferrer">
                <img className="vsc-thumb" src={uploadUrl(name)} alt={name} />
              </a>
            ) : (
              <span key={name} className="vsc-file">
                {name.replace(/^\d{8}-\d{6}-\d+-/, '')}
              </span>
            ),
          )}
        </div>
      )}
    </>
  );
}

function UserMessage({ m, onQuote }: { m: ChatMessage; onQuote: (t: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div className="vsc-item">
      {m.timestamp && <div className="vsc-time">{clock(m.timestamp)}</div>}
      <div ref={ref} className="vsc-user">
        <UserBody text={m.text} />
      </div>
      <Actions text={m.text} bodyRef={ref} onQuote={onQuote} />
    </div>
  );
}

/** A face from the office, messenger-style; a plain dot for someone not in it. */
function Face({ who, peer }: { who?: ChatAvatar; peer: boolean }) {
  if (!who) return <span className={`vsc-dot ${peer ? 'vsc-dot-peer' : 'vsc-dot-text'}`} />;
  return (
    <span className={`vsc-face ${peer ? 'vsc-face-peer' : ''}`}>
      <CharacterMugShot palette={who.palette} repeat={who.repeat} />
    </span>
  );
}

/** The agent's face in the header (fork feature): a click lists the cast, people and cats,
 *  and a pick dresses the agent as that character. */
function LookPicker({ agentId, who }: { agentId: number; who?: ChatAvatar }) {
  const cast = useCast();
  const [open, setOpen] = useState(false);
  if (!who) return null;
  return (
    <span className="vsc-look">
      <button
        type="button"
        className="vsc-look-btn"
        onClick={() => setOpen((o) => !o)}
        title={tr('Change look')}
        aria-label={tr('Change look')}
        aria-expanded={open}
      >
        <CharacterMugShot palette={who.palette} repeat={who.repeat} />
      </button>
      {open && (
        <div className="vsc-look-menu" role="menu">
          {cast.profiles.map((p, i) => (
            <button
              key={p.id}
              type="button"
              role="menuitem"
              className={`vsc-look-item ${i === who.palette ? 'vsc-look-on' : ''}`}
              onClick={() => {
                transport.send({ type: 'setAgentLook', agentId, palette: i });
                setOpen(false);
              }}
            >
              <CharacterMugShot palette={i} repeat={0} />
              <span>{characterLabel(p, i)}</span>
            </button>
          ))}
        </div>
      )}
    </span>
  );
}

function AssistantMessage({
  m,
  who,
  fallbackName,
  onQuote,
}: {
  m: ChatMessage;
  who?: ChatAvatar;
  /** The agent's own name when it has no role or teammate name. */
  fallbackName: string;
  onQuote: (t: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const peer = m.role === 'peer';
  const name = (who?.name || (peer ? m.from : fallbackName)) ?? '';
  return (
    <div className="vsc-row vsc-say">
      <Face who={who} peer={peer} />
      <div className="vsc-who">
        {name && <span className={`vsc-who-name ${peer ? 'vsc-who-peer' : ''}`}>{name}</span>}
        {peer && m.from && name !== m.from && <span className="vsc-who-id">{m.from}</span>}
        {m.timestamp && <span className="vsc-time">{clock(m.timestamp)}</span>}
      </div>
      <div ref={ref} className="vsc-text">
        <Markdown text={m.text} />
      </div>
      <Actions text={m.text} bodyRef={ref} onQuote={onQuote} />
    </div>
  );
}

function ThinkingRow({ m }: { m: ChatMessage }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="vsc-row">
      <span className="vsc-dot vsc-dot-muted" />
      <button type="button" className="vsc-fold" onClick={() => setOpen((o) => !o)}>
        {tr('Thought')} <span className="vsc-chev">{open ? '▾' : '▸'}</span>
      </button>
      {open && <div className="vsc-thinking">{m.text}</div>}
    </div>
  );
}

/** Claude Code's summary of the conversation before its context filled, folded. */
function SummaryRow({ m }: { m: ChatMessage }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="vsc-row">
      <span className="vsc-dot vsc-dot-muted" />
      <button type="button" className="vsc-fold" onClick={() => setOpen((o) => !o)}>
        {tr('Summary of the earlier conversation')}{' '}
        <span className="vsc-chev">{open ? '▾' : '▸'}</span>
      </button>
      {open && (
        <div className="vsc-text vsc-summary">
          <Markdown text={m.text} />
        </div>
      )}
    </div>
  );
}

function Io({ label, text }: { label: string; text: string }) {
  const [open, setOpen] = useState(false);
  const long = text.split('\n').length > 6 || text.length > 600;
  return (
    <div className="vsc-io-row">
      <span className="vsc-io-label">{label}</span>
      <pre
        className={`vsc-io-pre ${long && !open ? 'vsc-io-clip' : ''}`}
        onClick={() => long && setOpen((o) => !o)}
      >
        {text}
      </pre>
      <CopyButton text={text} />
    </div>
  );
}

function ToolRow({ m }: { m: ChatMessage }) {
  const tool = m.tool!;
  return (
    <div className="vsc-row">
      <span className={`vsc-dot ${tool.isError ? 'vsc-dot-error' : 'vsc-dot-tool'}`} />
      <div className="vsc-tool-head">
        <span className="vsc-tool-name">{tool.name}</span>
        {m.text && <span className="vsc-tool-sum">{m.text}</span>}
      </div>
      {(tool.input || tool.output) && (
        <div className="vsc-io">
          {tool.input && <Io label="IN" text={tool.input} />}
          {tool.output && <Io label="OUT" text={tool.output} />}
        </div>
      )}
    </div>
  );
}

/** Split text on http(s) URLs so they render as clickable links; trailing
 *  punctuation (the `)` in "(시안 https://…)") stays as text, out of the href. */
function linkify(text: string) {
  const out: Array<string | ReactElement> = [];
  let last = 0;
  for (const m of text.matchAll(/https?:\/\/[\w\-.~:/?#[\]@!$&'()*+,;=%]+/g)) {
    const start = m.index;
    let url = m[0];
    const trail = url.match(/[),.;:!?\]}'"]+$/)?.[0] ?? '';
    if (trail) url = url.slice(0, -trail.length);
    if (start > last) out.push(text.slice(last, start));
    out.push(
      <a key={start} href={url} target="_blank" rel="noreferrer" className="vsc-inline-link">
        {url}
      </a>,
    );
    if (trail) out.push(trail);
    last = start + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out.length ? out : text;
}

/** The agent's pending AskUserQuestion, as choices (fork feature): like the CLI's own
 *  picker, one pick per single-choice question (or the user's own words), any per
 *  multi-choice one. Several questions show one at a time under tabs, a pick moving on to
 *  the next unanswered; any answered can go, the rest skipped. Sent as the picker's keys
 *  into the agent's terminal. */
function QuestionCard({
  q,
  canAnswer,
  onAnswer,
}: {
  q: ChatQuestionSet;
  canAnswer: boolean;
  onAnswer: (answers: Array<{ choices: number[]; other?: string }>) => void;
}) {
  const [picks, setPicks] = useState<number[][]>(() => q.questions.map(() => []));
  const [others, setOthers] = useState<string[]>(() => q.questions.map(() => ''));
  const [useOther, setUseOther] = useState<boolean[]>(() => q.questions.map(() => false));
  const [at, setAt] = useState(0);
  const many = q.questions.length > 1;

  const isAnswered = (i: number) => {
    if (q.questions[i].multiSelect) return picks[i].length > 0;
    return useOther[i] ? !!others[i].trim() : picks[i].length === 1;
  };
  const answered = q.questions.filter((_, i) => isAnswered(i)).length;
  /** On from question `from` (just answered) to the next one with no answer, if any. */
  const moveOn = (from: number) => {
    const n = q.questions.length;
    for (let k = 1; k < n; k++) {
      const j = (from + k) % n;
      if (!isAnswered(j)) return setAt(j);
    }
  };
  const setAtIndex = <T,>(list: T[], i: number, v: T) => list.map((x, k) => (k === i ? v : x));
  const pick = (qi: number, oi: number, multi: boolean) => {
    setPicks((p) => {
      const cur = p[qi];
      if (!multi) return setAtIndex(p, qi, [oi]);
      return setAtIndex(p, qi, cur.includes(oi) ? cur.filter((x) => x !== oi) : [...cur, oi]);
    });
    if (!multi) {
      setUseOther((u) => setAtIndex(u, qi, false));
      moveOn(qi);
    }
  };
  const qq = q.questions[at];
  const submit = () => {
    if (answered === 0 || !canAnswer) return;
    onAnswer(
      q.questions.map((x, i) =>
        !x.multiSelect && useOther[i] ? { choices: [], other: others[i] } : { choices: picks[i] },
      ),
    );
  };

  return (
    <div
      className="vsc-question"
      onKeyDown={(e) => {
        // Fork: Ctrl+Enter (⌘+Enter) anywhere in the card sends the answers. Its default
        // is stopped, or a focused option would toggle too.
        if (e.key !== 'Enter' || !(e.ctrlKey || e.metaKey) || e.nativeEvent.isComposing) return;
        e.preventDefault();
        submit();
      }}
    >
      {many && (
        <div className="vsc-q-tabs" role="tablist">
          {q.questions.map((x, i) => (
            <button
              key={i}
              type="button"
              role="tab"
              aria-selected={i === at}
              className={`vsc-q-tab ${i === at ? 'vsc-q-tab-on' : ''}`}
              onClick={() => setAt(i)}
            >
              {isAnswered(i) && <span className="vsc-q-done">✓</span>}
              {x.header || `Q${i + 1}`}
            </button>
          ))}
        </div>
      )}
      {/* One question at a time, coming in as the last one goes. The Answer row under it
          always shows. */}
      <div className="vsc-q-list">
        <div key={at} className="vsc-q vsc-q-in">
          <div className="vsc-q-head">
            {!many && qq.header && <span className="vsc-chip">{qq.header}</span>}
            <span className="vsc-q-text">{linkify(qq.question)}</span>
          </div>
          {qq.options.map((o, oi) => {
            const on = picks[at].includes(oi) && (qq.multiSelect || !useOther[at]);
            return (
              <button
                key={oi}
                type="button"
                disabled={!canAnswer}
                onClick={() => pick(at, oi, qq.multiSelect)}
                className={`vsc-opt ${on ? 'vsc-opt-on' : ''}`}
              >
                <span className="vsc-opt-num">{oi + 1}.</span>
                <span className="vsc-opt-body">
                  <span className="vsc-opt-label">
                    {qq.multiSelect && <span className="vsc-check">{on ? '☑' : '☐'}</span>}
                    {o.label}
                  </span>
                  {o.description && <span className="vsc-opt-desc">{o.description}</span>}
                </span>
              </button>
            );
          })}
          {!qq.multiSelect && (
            <div className={`vsc-opt ${useOther[at] ? 'vsc-opt-on' : ''}`}>
              <span className="vsc-opt-num">{qq.options.length + 1}.</span>
              <input
                value={others[at]}
                disabled={!canAnswer}
                placeholder={tr('Other: type your own answer')}
                onFocus={() => setUseOther((u) => setAtIndex(u, at, true))}
                onChange={(e) => {
                  const v = e.target.value;
                  setOthers((o) => setAtIndex(o, at, v));
                  setUseOther((u) => setAtIndex(u, at, true));
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing && others[at].trim())
                    moveOn(at);
                }}
                className="vsc-opt-input"
              />
            </div>
          )}
          {many && qq.multiSelect && (
            <button
              type="button"
              className="vsc-btn vsc-btn-sm vsc-q-next"
              onClick={() => moveOn(at)}
            >
              {tr('Next')}
            </button>
          )}
        </div>
      </div>
      <div className="vsc-q-foot">
        <span className="vsc-muted">
          {!canAnswer
            ? tr('This agent has no terminal here: answer it in its own window')
            : many
              ? `${answered}/${q.questions.length} ${tr('answered')} · ${tr('unanswered ones are skipped')}`
              : tr('Answer here or in the terminal')}
        </span>
        <button
          type="button"
          className="vsc-btn"
          disabled={answered === 0 || !canAnswer}
          title="Ctrl+Enter"
          onClick={submit}
        >
          {tr('Answer')} <span className="vsc-kbd">Ctrl+Enter</span>
        </button>
      </div>
    </div>
  );
}

function PaperclipIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      aria-hidden
    >
      <path d="M10.5 4.5 5.4 9.6a1.5 1.5 0 0 0 2.1 2.1l5.6-5.6a3 3 0 0 0-4.2-4.2L3.3 7.5a4.5 4.5 0 0 0 6.4 6.4l4.1-4.1" />
    </svg>
  );
}

function SendIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      aria-hidden
    >
      <path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" />
    </svg>
  );
}

/**
 * An agent's chat window (fork feature, opened by right-clicking its character, its
 * team-panel row or a notice), laid out like the Claude Code VS Code chat: prompts in
 * boxes, then the agent's thinking, tool calls (IN/OUT) and replies on a timeline, and
 * an input with attach and send. Types into the agent's terminal.
 */
export function ChatWindow({
  agentId,
  faceOf,
  teammateFace,
  title,
  role,
  nickname,
  mentionables,
  pendingTool,
  working = false,
  activity,
  docked = false,
  onShowTerminal,
  onClose,
}: ChatWindowProps) {
  const [chat, setChat] = useState<ChatLoaded | null>(null);
  const [draft, setDraft] = useState('');
  const [roleDraft, setRoleDraft] = useState(role);
  const [savedRole, setSavedRole] = useState(role);
  const [notifyRole, setNotifyRole] = useState(true);
  const [nickDraft, setNickDraft] = useState(nickname);
  const [savedNick, setSavedNick] = useState(nickname);
  const [answeredId, setAnsweredId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(0);
  const [uploadFailed, setUploadFailed] = useState(false);
  /** Uploaded, waiting to go with the next message: shown as chips over the box. */
  const [attached, setAttached] = useState<Array<{ path: string; name: string; preview?: string }>>(
    [],
  );
  /** Claude Code's slash commands for this agent (fork: the "/" menu); null until asked. */
  const [commands, setCommands] = useState<SlashCommand[] | null>(null);
  const [menuIndex, setMenuIndex] = useState(0);
  const [menuDismissed, setMenuDismissed] = useState<string | null>(null);
  /** Fork: where the caret is in the box (the "@" menu reads the word before it). */
  const [caret, setCaret] = useState(0);
  /** Fork: the files of the agent's folder for "@", null until asked. */
  const [files, setFiles] = useState<string[] | null>(null);
  /** Fork: the agent the next message goes to instead (picked with "@"), once. */
  const [target, setTarget] = useState<{ id: number; name: string } | null>(null);
  /** The message count when a message went through the lead (fork); null = none waiting. */
  const [relayedAt, setRelayedAt] = useState<number | null>(null);
  /** Fork: a Markdown or HTML file from a message, open in the viewer over the office. */
  const [viewing, setViewing] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const atBottom = useRef(true);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const open = agentId !== null;

  useEffect(() => {
    if (agentId === null) return;
    setChat(null);
    setRoleDraft(role);
    setSavedRole(role);
    setNickDraft(nickname);
    setSavedNick(nickname);
    atBottom.current = true;
    setCommands(null);
    setFiles(null);
    setTarget(null);
    const off = transport.onMessage((msg) => {
      if (msg.type === 'chatLoaded' && msg.agentId === agentId) setChat(msg);
      if (msg.type === 'slashCommands' && msg.agentId === agentId) setCommands(msg.commands);
      if (msg.type === 'agentFiles' && msg.agentId === agentId) setFiles(msg.files);
    });
    const ask = () => transport.send({ type: 'requestChat', agentId });
    ask();
    // ponytail: polls while open; push on transcript change if this gets heavy.
    const timer = setInterval(ask, CHAT_POLL_MS);
    return () => {
      off();
      clearInterval(timer);
    };
    // The role and nickname only seed their fields when a window opens; later edits are the user's.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agentId]);

  // Escape closes (caught first, so the office's own Escape handling never sees it).
  useEffect(() => {
    if (!open || docked) return;
    const onKey = (e: KeyboardEvent) => {
      // A file viewer or diagram over the chat (a <dialog>) closes first, on its own.
      if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
      e.stopPropagation();
      closeRef.current();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, docked]);

  // New messages keep the list at the bottom, unless the user scrolled up to read.
  const last = chat?.messages.at(-1);
  const contentKey = [
    chat?.messages.length ?? 0,
    last?.text.length ?? 0,
    last?.tool?.output?.length ?? 0,
    chat?.question?.toolUseId ?? '',
    working ? 'working' : '',
  ].join('|');
  useLayoutEffect(() => {
    const list = listRef.current;
    if (list && atBottom.current) list.scrollTop = list.scrollHeight;
  }, [contentKey]);
  // Fork: diagrams (and images) take their size after that: still the bottom, if it was.
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const resized = new ResizeObserver(() => {
      if (atBottom.current) list.scrollTop = list.scrollHeight;
    });
    for (const row of list.children) resized.observe(row);
    return () => resized.disconnect();
  }, [contentKey]);

  // The box grows with what is typed, up to a third of the screen.
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, window.innerHeight * 0.33)}px`;
  }, [draft, open]);

  if (agentId === null) {
    if (viewing !== null) setViewing(null);
    return null;
  }

  const canType = chat !== null && chat.send !== 'none' && !chat.blocked;
  // The "/" menu: while the box holds just "/word" for an agent typed into directly.
  const slashQuery =
    chat?.send === 'direct' && /^\/\S*$/.test(draft) ? draft.slice(1).toLowerCase() : null;
  if (slashQuery !== null && commands === null) {
    setCommands([]);
    transport.send({ type: 'requestSlashCommands', agentId });
  }
  const pickCommand = (c: SlashCommand) => {
    setDraft(`/${c.name} `);
    setMenuIndex(0);
    inputRef.current?.focus();
  };
  const slashMenu: MenuEntry[] =
    slashQuery === null
      ? []
      : (commands ?? [])
          .filter((c) => c.name.toLowerCase().includes(slashQuery))
          .sort(
            (a, b) =>
              Number(!a.name.toLowerCase().startsWith(slashQuery)) -
                Number(!b.name.toLowerCase().startsWith(slashQuery)) ||
              a.name.localeCompare(b.name),
          )
          .slice(0, 8)
          .map((c) => ({
            key: c.name,
            label: `/${c.name}`,
            hint: c.argumentHint,
            desc: c.description,
            pick: () => pickCommand(c),
          }));
  // Fork: the "@" menu: the word after an "@" before the caret names an agent (the next
  // message goes to it) or a file of this agent's folder (its path goes in, as "@path").
  const mention = canType ? /(^|\s)@([^\s@]*)$/.exec(draft.slice(0, caret)) : null;
  const mentionQuery = mention ? mention[2].toLowerCase() : null;
  if (mentionQuery !== null && files === null) {
    setFiles([]);
    transport.send({ type: 'requestAgentFiles', agentId });
  }
  const replaceMention = (text: string) => {
    const start = caret - (mention ? mention[2].length + 1 : 0);
    setDraft(draft.slice(0, start) + text + draft.slice(caret));
    const at = start + text.length;
    setCaret(at);
    setMenuIndex(0);
    requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.setSelectionRange(at, at);
    });
  };
  const mentionMenu: MenuEntry[] =
    mentionQuery === null
      ? []
      : [
          ...(mentionables?.() ?? [])
            .filter((m) => `${m.name} ${m.sub}`.toLowerCase().includes(mentionQuery))
            .slice(0, 6)
            .map((m) => ({
              key: `agent-${m.id}`,
              label: `@${m.name}`,
              desc: m.sub,
              face: { palette: m.palette, repeat: m.repeat },
              pick: () => {
                setTarget({ id: m.id, name: m.name });
                replaceMention('');
              },
            })),
          ...(files ?? [])
            .map((f) => {
              const base = f.slice(f.lastIndexOf('/') + 1).toLowerCase();
              const rank = base.startsWith(mentionQuery)
                ? 0
                : base.includes(mentionQuery)
                  ? 1
                  : f.toLowerCase().includes(mentionQuery)
                    ? 2
                    : 3;
              return { f, rank };
            })
            .filter((x) => x.rank < 3)
            .sort((a, b) => a.rank - b.rank || a.f.length - b.f.length)
            .slice(0, 10)
            .map(({ f }) => ({
              key: `file-${f}`,
              label: f.slice(f.lastIndexOf('/') + 1),
              desc: f.includes('/') ? f.slice(0, f.lastIndexOf('/')) : '',
              pick: () => replaceMention(`@${f} `),
            })),
        ];
  const menu: MenuEntry[] =
    menuDismissed === draft ? [] : slashMenu.length > 0 ? slashMenu : mentionMenu;
  const menuAt = Math.min(menuIndex, Math.max(0, menu.length - 1));
  const question = chat?.question && chat.question.toolUseId !== answeredId ? chat.question : null;
  const canSend = canType && (!!draft.trim() || attached.length > 0);
  const submit = () => {
    if (!canSend) return;
    // The files go as their paths, one per line after the words (Claude Code reads a
    // file, image or not, from its path).
    const text = [draft.trim(), ...attached.map((a) => a.path)].filter(Boolean).join('\n');
    // Fork: to the agent picked with "@", this once; else to this chat's agent.
    transport.send({ type: 'sendChat', agentId: target?.id ?? agentId, text });
    // Through the lead it goes once the lead's turn ends: say so until the reply shows.
    if (!target && chat?.send === 'viaLead') setRelayedAt(chat.messages.length);
    setTarget(null);
    for (const a of attached) if (a.preview) URL.revokeObjectURL(a.preview);
    setAttached([]);
    setDraft('');
    atBottom.current = true;
  };
  const quote = (text: string) => {
    setDraft((d) => (d ? `${d.trimEnd()}\n\n` : '') + quoted(text));
    inputRef.current?.focus();
  };
  // Files go to the server now, and wait as chips until the message is sent.
  const attach = (files: Iterable<File>) => {
    const list = [...files];
    if (!list.length || !canType) return;
    setUploadFailed(false);
    setUploading((n) => n + list.length);
    for (const file of list) {
      void uploadFile(file).then((path) => {
        setUploading((n) => n - 1);
        if (!path) return setUploadFailed(true);
        const preview = file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined;
        setAttached((list) => [...list, { path, name: file.name || 'image', preview }]);
        inputRef.current?.focus();
      });
    }
  };
  const roleChanged = roleDraft.trim() !== savedRole.trim();
  const saveRole = () => {
    if (!roleChanged) return;
    transport.send({
      type: 'setAgentRole',
      agentId,
      role: roleDraft,
      notify: notifyRole && canType,
    });
    setSavedRole(roleDraft);
  };
  const saveNickname = () => {
    if (nickDraft.trim() === savedNick.trim()) return;
    transport.send({ type: 'setAgentNickname', agentId, nickname: nickDraft });
    setSavedNick(nickDraft);
  };
  let status = hintFor(chat);
  if (uploadFailed) status = "Couldn't upload that file";
  if (uploading > 0) status = 'Uploading…';

  const panel = (
    <div
      className={`vsc ${docked ? 'vsc-docked' : ''}`}
      data-no-translate
      onClick={(e) => {
        e.stopPropagation();
        // Fork: a file path in a message (Markdown.tsx), in the chat or in the viewer itself.
        // The docked (desktop) chat opens it over the office (DocDock.tsx), the rest in a dialog.
        const link = (e.target as Element).closest<HTMLElement>('[data-open-path]');
        if (!link) return;
        e.preventDefault();
        const path = link.dataset.openPath ?? null;
        if (docked && path) openDoc(path);
        else setViewing(path);
      }}
    >
      <div className="vsc-head">
        {agentId !== null && <LookPicker agentId={agentId} who={faceOf?.(agentId)} />}
        <input
          value={nickDraft}
          placeholder={title}
          title={title}
          onChange={(e) => setNickDraft(e.target.value)}
          onBlur={saveNickname}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) saveNickname();
          }}
          className="vsc-nick"
          aria-label={tr('Nickname')}
        />
        <input
          value={roleDraft}
          placeholder={tr('e.g. reviewer, researcher')}
          onChange={(e) => setRoleDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) saveRole();
          }}
          className="vsc-role"
          aria-label={tr('Role')}
        />
        <label className="vsc-muted vsc-notify">
          <input
            type="checkbox"
            checked={notifyRole && canType}
            disabled={!canType}
            onChange={(e) => setNotifyRole(e.target.checked)}
          />
          {tr('Tell the agent too')}
        </label>
        <button
          type="button"
          className="vsc-btn vsc-btn-sm"
          disabled={!roleChanged}
          onClick={saveRole}
        >
          {tr('Save role')}
        </button>
        {onShowTerminal && (
          <button type="button" className="vsc-act vsc-term" onClick={onShowTerminal}>
            {tr('Terminal')}
          </button>
        )}
        <button type="button" className="vsc-close" onClick={onClose} aria-label={tr('Close')}>
          ×
        </button>
      </div>

      <div
        ref={listRef}
        className="vsc-list"
        onScroll={(e) => {
          const el = e.currentTarget;
          atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < STICK_TO_BOTTOM_PX;
        }}
      >
        {chat?.messages.map((m, i) => {
          const key = `${i}-${m.role}-${m.timestamp ?? ''}`;
          if (m.role === 'user') return <UserMessage key={key} m={m} onQuote={quote} />;
          if (m.role === 'thinking') return <ThinkingRow key={key} m={m} />;
          if (m.role === 'summary') return <SummaryRow key={key} m={m} />;
          if (m.role === 'tool' && m.tool) return <ToolRow key={key} m={m} />;
          let who = faceOf?.(agentId);
          if (m.role === 'peer') {
            who =
              m.fromAgentId !== undefined
                ? faceOf?.(m.fromAgentId)
                : m.from
                  ? teammateFace?.(m.from, agentId)
                  : undefined;
          }
          return (
            <AssistantMessage key={key} m={m} who={who} fallbackName={title} onQuote={quote} />
          );
        })}
        {chat && chat.messages.length === 0 && <p className="vsc-muted">{tr('No messages yet')}</p>}
        {working && chat && !chat.blocked && !question && <WorkingRow activity={activity} />}
        {relayedAt !== null && chat && chat.messages.length <= relayedAt && (
          <p className="vsc-relay">
            {tr('Handed to the team lead: it passes it on when its current turn ends')}
          </p>
        )}
      </div>

      <div className="vsc-foot">
        {chat?.blocked && !question && (
          <div className="vsc-banner">
            <span>{chat.permission?.question ?? tr('Needs your OK in the terminal')}</span>
            {pendingTool && <code className="vsc-banner-code">{pendingTool}</code>}
            {chat.permission && (
              <div className="vsc-perm-opts">
                {chat.permission.options.map((o, i) => (
                  <button
                    key={i}
                    type="button"
                    className={`vsc-perm-opt ${i === 0 ? 'vsc-perm-yes' : ''}`}
                    onClick={() =>
                      transport.send({ type: 'answerPermission', agentId, choice: i + 1 })
                    }
                  >
                    <span className="vsc-opt-num">{i + 1}.</span> {o}
                  </button>
                ))}
              </div>
            )}
            {onShowTerminal && (
              <button type="button" className="vsc-link" onClick={onShowTerminal}>
                {tr('Open the terminal')}
              </button>
            )}
          </div>
        )}
        {question && (
          <QuestionCard
            key={question.toolUseId}
            q={question}
            canAnswer={chat?.send === 'direct'}
            onAnswer={(answers) => {
              transport.send({
                type: 'answerQuestion',
                agentId,
                toolUseId: question.toolUseId,
                answers,
              });
              setAnsweredId(question.toolUseId);
              atBottom.current = true;
            }}
          />
        )}
        <div
          className={`vsc-input ${canType ? '' : 'vsc-input-off'}`}
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes('Files')) e.preventDefault();
          }}
          onDrop={(e) => {
            if (!e.dataTransfer.files.length) return;
            e.preventDefault();
            attach(e.dataTransfer.files);
          }}
        >
          {menu.length > 0 && (
            <div className="vsc-slash" role="listbox">
              {menu.map((c, i) => (
                <button
                  key={c.key}
                  type="button"
                  role="option"
                  aria-selected={i === menuAt}
                  className={`vsc-slash-item ${i === menuAt ? 'vsc-slash-on' : ''}`}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    c.pick();
                  }}
                  onMouseEnter={() => setMenuIndex(i)}
                >
                  {c.face && (
                    <span className="vsc-mention-face">
                      <CharacterMugShot palette={c.face.palette} repeat={c.face.repeat} />
                    </span>
                  )}
                  <span className="vsc-slash-name">{c.label}</span>
                  {c.hint && <span className="vsc-slash-hint">{c.hint}</span>}
                  <span className="vsc-slash-desc">{c.desc}</span>
                </button>
              ))}
            </div>
          )}
          {target && (
            <div className="vsc-target">
              <span>
                → {target.name} {tr('(this message only)')}
              </span>
              <button
                type="button"
                className="vsc-unattach"
                aria-label={tr('Remove')}
                onClick={() => setTarget(null)}
              >
                ×
              </button>
            </div>
          )}
          {attached.length > 0 && (
            <div className="vsc-files vsc-files-pending">
              {attached.map((a) => (
                <span key={a.path} className="vsc-pending" title={a.name}>
                  {a.preview ? (
                    <img className="vsc-thumb vsc-thumb-sm" src={a.preview} alt={a.name} />
                  ) : (
                    <span className="vsc-file">{a.name}</span>
                  )}
                  <button
                    type="button"
                    className="vsc-unattach"
                    aria-label={tr('Remove')}
                    onClick={() => {
                      if (a.preview) URL.revokeObjectURL(a.preview);
                      setAttached((list) => list.filter((x) => x.path !== a.path));
                    }}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
          <textarea
            ref={inputRef}
            value={draft}
            rows={2}
            disabled={!canType}
            placeholder={tr('Message')}
            onChange={(e) => {
              setDraft(e.target.value);
              setCaret(e.target.selectionStart);
              setMenuIndex(0);
            }}
            onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
            onPaste={(e) => {
              // A pasted screenshot or file uploads; pasted text stays text.
              if (!e.clipboardData.files.length) return;
              e.preventDefault();
              attach(e.clipboardData.files);
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              // The "/" and "@" menus: arrows move, Enter or Tab completes, Escape closes it.
              if (menu.length > 0) {
                if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                  e.preventDefault();
                  const step = e.key === 'ArrowDown' ? 1 : -1;
                  setMenuIndex((menuAt + step + menu.length) % menu.length);
                  return;
                }
                if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Tab') {
                  e.preventDefault();
                  menu[menuAt].pick();
                  return;
                }
                if (e.key === 'Escape') {
                  e.preventDefault();
                  e.stopPropagation();
                  setMenuDismissed(draft);
                  return;
                }
              }
              // Enter while an IME is composing (한글) only commits the syllable (above).
              if (e.key !== 'Enter' || e.shiftKey) return;
              e.preventDefault();
              submit();
            }}
          />
          <div className="vsc-input-bar">
            <input
              ref={fileRef}
              type="file"
              multiple
              hidden
              onChange={(e) => {
                if (e.target.files) attach(e.target.files);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              className="vsc-icon-btn"
              disabled={!canType}
              title={tr('Attach files (or paste / drop them into the box)')}
              onClick={() => fileRef.current?.click()}
            >
              <PaperclipIcon />
            </button>
            <span className="vsc-hint">{tr(status)}</span>
            {/* Fork: stop the answer in progress, like Esc in its terminal (the menu's "rest"). */}
            {working && agentId !== null && (
              <button
                type="button"
                className="vsc-send vsc-stop"
                onClick={() => transport.send({ type: 'interruptAgent', agentId })}
                title={tr('Stop answering (Esc in its terminal)')}
                aria-label={tr('Stop answering (Esc in its terminal)')}
              >
                <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
                  <rect x="1" y="1" width="10" height="10" rx="1.5" fill="currentColor" />
                </svg>
              </button>
            )}
            <button
              type="button"
              className="vsc-send"
              disabled={!canSend}
              onClick={submit}
              title={tr('Send')}
            >
              <SendIcon />
            </button>
          </div>
        </div>
      </div>
      {viewing && <FileViewer key={viewing} path={viewing} onClose={() => setViewing(null)} />}
    </div>
  );
  if (docked) return panel;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-8 bg-black/50"
      onClick={onClose}
    >
      {panel}
    </div>
  );
}
