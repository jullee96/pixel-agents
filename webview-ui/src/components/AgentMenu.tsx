import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

import type { ClientMessage } from '../../../core/src/messages.js';
import { useCast } from '../characters/castStore.js';
import { characterLabel } from '../characters/profiles.js';
import { translateKo } from '../i18n/ko.js';
import { isKoreanMode } from '../i18n/koreanMode.js';
import { transport } from '../transport/index.js';
import { claudeAccounts, subscribeUsage } from '../usage/usageStore.js';
import { CharacterMugShot } from './CharacterMugShot.js';
import {
  isCurrentModel,
  modelLabel,
  noteCatalog,
  useModelChoices,
  useOlderModels,
} from './modelNames.js';

/** Its own words through 한국어 mode's dictionary: the menu holds the user's names and roles,
 *  so it is never run through the page translator (as the chat window). */
const KOREAN = isKoreanMode();
function tr(text: string): string {
  return (KOREAN && translateKo(text)) || text;
}

const CLI_NAMES: Record<string, string> = { claude: 'Claude Code', codex: 'Codex' };
interface AgentMenuProps {
  agentId: number;
  /** Where the right-click was (viewport px). */
  x: number;
  y: number;
  palette: number;
  nickname: string;
  role: string;
  /** The CLI it runs, when it can switch (a terminal of its own, not a Teammate). */
  switchFrom?: string;
  /** A Teammate (no terminal of its own): removing it only takes it off the screen. */
  isTeammate: boolean;
  onOpenChat: () => void;
  onClose: () => void;
}

type Panel = 'main' | 'look' | 'nickname' | 'role' | 'switch' | 'account' | 'model' | 'remove';

/**
 * An agent's menu (fork feature), a right-click on its character or its team-panel row:
 * open its chat, dress it as another character, give it a nickname or a role, run it on
 * the other CLI, stop what it is doing, or remove it.
 */
export function AgentMenu({
  agentId,
  x,
  y,
  palette,
  nickname,
  role,
  switchFrom,
  isTeammate,
  onOpenChat,
  onClose,
}: AgentMenuProps) {
  const modelChoices = useModelChoices();
  const olderModels = useOlderModels();
  const [showOlder, setShowOlder] = useState(false);
  const cast = useCast();
  const [panel, setPanel] = useState<Panel>('main');
  const [text, setText] = useState('');
  const [notify, setNotify] = useState(true);
  const ref = useRef<HTMLDivElement>(null);
  const switchTo = switchFrom === 'codex' ? 'claude' : 'codex';
  // Fork: the Claude accounts, and which one this agent runs on (asked on opening).
  const accounts = useSyncExternalStore(subscribeUsage, claudeAccounts);
  useEffect(() => {
    transport.send({ type: 'requestClaudeAccounts' });
  }, []);
  const onAccount = accounts?.agents?.[String(agentId)];
  const accountName = accounts?.accounts.find((a) => a.id === onAccount)?.name;
  const canMoveAccount = switchFrom === 'claude' && (accounts?.accounts.length ?? 0) > 1;
  // Fork: the model of its last reply (asked on opening); a Claude agent's own terminal
  // takes another, a Teammate's Lead is asked (it picks its teammates' models).
  const codex = switchFrom === 'codex' && !isTeammate;
  const [codexModels, setCodexModels] = useState<string[] | null>(null);
  const [model, setModel] = useState<string | null>(null);
  useEffect(() => {
    const off = transport.onMessage((msg) => {
      if (msg.type === 'agentModel' && msg.agentId === agentId) {
        setModel(msg.model);
        if (codex) setCodexModels(msg.codexModels ?? []);
        noteCatalog(msg.claudeModels);
      }
    });
    transport.send({ type: 'requestAgentModel', agentId });
    return off;
  }, [agentId, codex]);
  const canSetModel = codex || isTeammate || switchFrom === 'claude';

  useEffect(() => {
    const press = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('pointerdown', press, true);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('pointerdown', press, true);
      window.removeEventListener('keydown', key);
    };
  }, [onClose]);

  const done = (msg: ClientMessage) => {
    transport.send(msg);
    onClose();
  };
  const edit = (next: Panel, value: string) => {
    setText(value);
    setPanel(next);
  };
  const save = () =>
    panel === 'nickname'
      ? done({ type: 'setAgentNickname', agentId, nickname: text })
      : done({ type: 'setAgentRole', agentId, role: text, notify });

  return (
    <div
      ref={ref}
      className="agent-menu"
      data-no-translate
      role="menu"
      style={{
        left: Math.min(x, window.innerWidth - 290),
        top: Math.min(y, window.innerHeight - 380),
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {panel === 'main' && (
        <>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onOpenChat();
              onClose();
            }}
          >
            {tr('Open chat')}
          </button>
          <button type="button" role="menuitem" onClick={() => setPanel('look')}>
            {tr('Change look')} ▸
          </button>
          <button type="button" role="menuitem" onClick={() => edit('nickname', nickname)}>
            {tr('Change nickname')}
          </button>
          <button type="button" role="menuitem" onClick={() => edit('role', role)}>
            {tr('Change role')}
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={!canSetModel}
            onClick={() => setPanel('model')}
          >
            {tr(canSetModel ? 'Change model' : 'Model')}{' '}
            <span className="agent-menu-note">
              ({model ? modelLabel(model) : model === '' ? '?' : '…'})
            </span>
            {canSetModel && ' ▸'}
          </button>
          {canMoveAccount && (
            <button type="button" role="menuitem" onClick={() => setPanel('account')}>
              {tr('Claude account')}: {accountName ?? '…'} ▸
            </button>
          )}
          {switchFrom && (
            <button type="button" role="menuitem" onClick={() => setPanel('switch')}>
              {tr(`Switch to ${CLI_NAMES[switchTo]}`)}
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            onClick={() => done({ type: 'interruptAgent', agentId })}
          >
            {tr('Stop work (rest)')}
          </button>
          <button
            type="button"
            role="menuitem"
            className="agent-menu-danger"
            onClick={() => setPanel('remove')}
          >
            {tr('Remove')}
          </button>
        </>
      )}

      {panel === 'remove' && (
        <div className="agent-menu-form">
          <p>
            {tr(
              isTeammate
                ? 'Take this teammate off the screen? It goes on running: to stop it, ask its lead.'
                : "End this agent's session and take it out of the office? Its conversation stays in Recent conversations, to resume.",
            )}
          </p>
          <button
            type="button"
            className="agent-menu-primary agent-menu-danger-fill"
            onClick={() => done({ type: 'closeAgent', id: agentId })}
          >
            {tr('Remove')}
          </button>
          <button type="button" onClick={onClose}>
            {tr('Cancel')}
          </button>
        </div>
      )}

      {panel === 'look' && (
        <div className="agent-menu-looks">
          {cast.profiles.map((p, i) => (
            <button
              key={p.id}
              type="button"
              role="menuitem"
              className={`vsc-look-item ${i === palette ? 'vsc-look-on' : ''}`}
              onClick={() => done({ type: 'setAgentLook', agentId, palette: i })}
            >
              <CharacterMugShot palette={i} repeat={0} />
              <span>{characterLabel(p, i)}</span>
            </button>
          ))}
        </div>
      )}

      {(panel === 'nickname' || panel === 'role') && (
        <div className="agent-menu-form">
          <input
            autoFocus
            value={text}
            placeholder={panel === 'role' ? tr('e.g. reviewer, researcher') : ''}
            aria-label={tr(panel === 'role' ? 'Role' : 'Nickname')}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) save();
            }}
          />
          {panel === 'role' && (
            <label>
              <input
                type="checkbox"
                checked={notify}
                onChange={(e) => setNotify(e.target.checked)}
              />
              {tr('Tell the agent too')}
            </label>
          )}
          <button type="button" className="agent-menu-primary" onClick={save}>
            {tr(panel === 'role' ? 'Save role' : 'Save')}
          </button>
        </div>
      )}

      {panel === 'model' && codex && (
        <div className="agent-menu-form codex-model-menu">
          <p>작업이 끝나면 선택한 모델로 같은 대화를 다시 열어요.</p>
          {codexModels === null ? (
            <p>모델을 불러오는 중이에요.</p>
          ) : (
            !codexModels.length && <p>Codex 모델 목록을 읽지 못했어요.</p>
          )}
          {codexModels?.map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === model}
              onClick={() => done({ type: 'setAgentModel', agentId, model: id })}
            >
              {id}
              {id === model && ' ✓'}
            </button>
          ))}
        </div>
      )}
      {panel === 'model' && !codex && (
        <div className="agent-menu-form">
          <p>
            {tr(
              isTeammate
                ? "A teammate's model is its lead's to pick: the lead is asked to start it again on this one."
                : 'Typed into its terminal as /model: from its next reply on.',
            )}
          </p>
          {[...modelChoices, ...(showOlder ? olderModels : [])].map(({ alias, label }) => (
            <button
              key={alias}
              type="button"
              className={isCurrentModel(alias, model ?? '') ? 'agent-menu-primary' : undefined}
              onClick={() => done({ type: 'setAgentModel', agentId, model: alias })}
            >
              {label}
              {isCurrentModel(alias, model ?? '')
                ? ` (${tr('now')}: ${modelLabel(model ?? '')})`
                : ''}
            </button>
          ))}
          {olderModels.length > 0 && (
            <button type="button" onClick={() => setShowOlder((s) => !s)}>
              {showOlder ? '이전 모델 접기 ▴' : `이전 모델 ${olderModels.length}개 ▾`}
            </button>
          )}
        </div>
      )}

      {panel === 'account' && accounts && (
        <div className="agent-menu-form">
          <p>
            {tr('Close this terminal and resume the same conversation on another Claude account.')}
          </p>
          {accounts.accounts.map((a) => (
            <button
              key={a.id}
              type="button"
              className={a.id === onAccount ? 'agent-menu-primary' : undefined}
              disabled={a.id === onAccount || !a.loggedIn}
              title={[a.email, a.org].filter(Boolean).join(' · ') || undefined}
              onClick={() => done({ type: 'switchAgentAccount', agentId, accountId: a.id })}
            >
              {a.name}
              {a.id === onAccount
                ? ` (${tr('now')})`
                : a.loggedIn
                  ? ''
                  : ` (${tr('Log in needed')})`}
            </button>
          ))}
        </div>
      )}

      {panel === 'switch' && switchFrom && (
        <div className="agent-menu-form">
          <p>
            {tr(
              `Close this terminal and run the agent on ${CLI_NAMES[switchTo]}: it gets the recent conversation to carry on, or the ${CLI_NAMES[switchTo]} session it had before.`,
            )}
          </p>
          <button
            type="button"
            className="agent-menu-primary"
            onClick={() => done({ type: 'switchAgentProvider', agentId, providerId: switchTo })}
          >
            {tr(`Switch to ${CLI_NAMES[switchTo]}`)}
          </button>
          <button type="button" onClick={onClose}>
            {tr('Cancel')}
          </button>
        </div>
      )}
    </div>
  );
}
