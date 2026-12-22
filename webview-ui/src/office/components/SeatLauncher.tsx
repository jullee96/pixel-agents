import { useEffect, useState } from 'react';

import { useCast } from '../../characters/castStore.js';
import { characterLabel } from '../../characters/profiles.js';
import { CharacterMugShot } from '../../components/CharacterMugShot.js';
import { noteCatalog, useModelChoices } from '../../components/modelNames.js';
import { transport } from '../../transport/index.js';
import type { OfficeState } from '../engine/officeState.js';
import type { SeatOwner } from '../seatLaunch.js';
import {
  seatAgent,
  seatName,
  seatOwners,
  seatTitle,
  TEAM_LEAD,
  teammateRequest,
} from '../seatLaunch.js';

/** How long a resumed session gets to show up in the office, and how long its terminal
 *  then gets to settle before /model is typed into it. */
const RESUME_WAIT_MS = 120_000;
const MODEL_SETTLE_MS = 8_000;

interface SeatLauncherProps {
  /** The room tag that was clicked (a SEAT_OWNERS key). */
  room: string;
  /** Under its tag, in viewport pixels (the panel is fixed on the page). */
  x: number;
  y: number;
  officeState: OfficeState;
  onClose: () => void;
}

/** The CLIs a session seat can come back in. */
const SEAT_CLIS: ReadonlyArray<readonly [string, string]> = [
  ['claude', 'Claude'],
  ['codex', 'Codex'],
];

/**
 * Fork: a room tag's launcher, shown when the room's owner is away (a present owner's
 * chat opens instead): pick a model, then the owner is brought in. A session's seat also
 * picks its name, its character (none = the one it wore) and the CLI to come back in.
 */
export function SeatLauncher({ room, x, y, officeState, onClose }: SeatLauncherProps) {
  // Claude Code's model list (Opus 5.6 the day it has it); Opus until another is picked.
  const modelChoices = useModelChoices();
  const owner = seatOwners()[room];
  const [picked, setModel] = useState<string | null>(null);
  const model =
    picked ??
    modelChoices.find((c) => c.alias === 'opus' || c.alias.startsWith('claude-opus'))?.alias ??
    'opus';
  // The name last given in this seat's role wins over the character's name in its title.
  const [name, setName] = useState(() => (owner ? seatName(owner) || owner.name : ''));
  const [palette, setPalette] = useState<number | undefined>(undefined);
  const [cli, setCli] = useState('claude');
  const cast = useCast();
  const [codexModels, setCodexModels] = useState<string[]>([]);
  const [codexModel, setCodexModel] = useState('');
  useEffect(() => {
    const off = transport.onMessage((msg) => {
      if (msg.type !== 'agentModel' || msg.agentId !== 0) return;
      setCodexModels(msg.codexModels ?? []);
      noteCatalog(msg.claudeModels);
    });
    transport.send({ type: 'requestAgentModel', agentId: 0 });
    return off;
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  if (!owner) return null;

  const leadOwner = TEAM_LEAD && seatOwners()[TEAM_LEAD.area];
  const leadId =
    owner.kind === 'teammate' && leadOwner
      ? seatAgent(leadOwner, officeState.characters.values(), officeState.agentSessions)
      : undefined;
  const leadAway = owner.kind === 'teammate' && leadId === undefined;
  const modelName = modelChoices.find((c) => c.alias === model)?.label ?? model;
  // A session's name is picked below, so its title is the seat alone ("두부 · 파트장" -> "파트장").
  const heading = owner.kind === 'teammate' ? owner.title : seatTitle(owner);
  const launch = () => {
    if (owner.kind === 'independent') {
      transport.send({
        type: 'launchAgent',
        directoryPath: owner.directoryPath || undefined,
        providerId: cli === 'codex' ? 'codex' : 'claude',
        nickname: name.trim() || seatName(owner) || undefined,
        role: heading,
        palette,
        model: cli === 'codex' ? codexModel || undefined : model,
      });
    } else if (owner.kind === 'session') {
      transport.send({
        type: 'resumeConversation',
        sessionId: owner.sessionId,
        directoryPath: owner.directoryPath,
        nickname: name.trim(),
        palette,
        providerId: cli,
        model: cli === 'codex' ? codexModel || undefined : undefined,
      });
      // Codex runs its own models; /model is Claude Code's.
      if (cli === 'claude') setModelWhenIn(officeState, owner, model);
    } else if (leadId !== undefined) {
      transport.send({
        type: 'sendChat',
        agentId: leadId,
        text: teammateRequest(room, owner, modelName),
      });
    }
    onClose();
  };

  return (
    <div
      className="seat-launcher fixed pointer-events-auto"
      style={{ left: x, top: y }}
      role="dialog"
      aria-label={`${owner.title} 띄우기`}
      data-no-translate
    >
      <div className="seat-launcher-head">
        <span>{heading} 띄우기</span>
        <button type="button" onClick={onClose} aria-label="닫기">
          ✕
        </button>
      </div>
      {leadAway ? (
        <p className="seat-launcher-note">
          {TEAM_LEAD
            ? `${TEAM_LEAD.name}가 꺼져 있어요. ${TEAM_LEAD.area}을 눌러 먼저 띄워 주세요.`
            : '팀원을 띄울 팀장이 설정되어 있지 않아요.'}
        </p>
      ) : (
        <>
          {owner.kind !== 'teammate' && (
            <>
              <input
                className="seat-launcher-name"
                value={name}
                maxLength={30}
                placeholder="이름 (비우면 그대로)"
                aria-label="이름"
                onChange={(e) => setName(e.target.value)}
              />
              <div className="seat-launcher-looks" role="radiogroup" aria-label="캐릭터">
                {cast.profiles.map((p, i) => (
                  <button
                    key={p.id}
                    type="button"
                    role="radio"
                    aria-checked={palette === i}
                    className={`vsc-look-item ${palette === i ? 'vsc-look-on' : ''}`}
                    onClick={() => setPalette(palette === i ? undefined : i)}
                  >
                    <CharacterMugShot palette={i} repeat={0} />
                    <span>{characterLabel(p, i)}</span>
                  </button>
                ))}
              </div>
              <div
                className="seat-launcher-models seat-launcher-clis"
                role="radiogroup"
                aria-label="CLI"
              >
                {SEAT_CLIS.map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={cli === k}
                    className={cli === k ? 'on' : ''}
                    onClick={() => setCli(k)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </>
          )}
          {cli === 'codex' && (
            <select
              className="seat-launcher-name codex-picker"
              aria-label="Codex 모델"
              value={codexModel}
              onChange={(e) => setCodexModel(e.target.value)}
            >
              <option value="">Codex 기본 모델</option>
              {codexModels.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          )}
          {cli === 'claude' && (
            <div className="seat-launcher-models" role="radiogroup" aria-label="모델">
              {modelChoices.map(({ alias, label }) => (
                <button
                  key={alias}
                  type="button"
                  role="radio"
                  aria-checked={model === alias}
                  className={model === alias ? 'on' : ''}
                  onClick={() => setModel(alias)}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          <p className="seat-launcher-note">
            {owner.kind === 'independent'
              ? '팀장 없이 독립 실행해요. 새 대화로 시작해요.'
              : owner.kind === 'teammate'
                ? `${TEAM_LEAD?.name ?? '팀장'}에게 이 모델로 띄워 달라고 보내요.`
                : cli === 'codex'
                  ? '마지막 대화를 인수인계로 넘겨 Codex로 띄워요(전에 쓰던 Codex 대화가 있으면 이어서).'
                  : '마지막 대화를 이어서 띄우고 이 모델로 바꿔요. 캐릭터를 안 고르면 전과 같아요.'}
          </p>
          <button type="button" className="seat-launcher-go" onClick={launch}>
            띄우기
          </button>
        </>
      )}
    </div>
  );
}

/** Once the resumed session's agent is in the office and its terminal has settled,
 *  its model is set (/model typed into it, as the agent menu does). */
// ponytail: a fixed settle delay; a very long transcript (hundreds of MB) may
// still be loading then and miss the /model. Pick the model from the agent menu if so.
function setModelWhenIn(officeState: OfficeState, owner: SeatOwner, model: string): void {
  const started = Date.now();
  const timer = setInterval(() => {
    const agentId = seatAgent(owner, officeState.characters.values(), officeState.agentSessions);
    if (agentId !== undefined) {
      clearInterval(timer);
      setTimeout(() => transport.send({ type: 'setAgentModel', agentId, model }), MODEL_SETTLE_MS);
    } else if (Date.now() - started > RESUME_WAIT_MS) {
      clearInterval(timer);
    }
  }, 1000);
}
