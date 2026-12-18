import { useEffect, useState } from 'react';

import type { ModelAlias } from '../../../../core/src/messages.js';
import { transport } from '../../transport/index.js';
import type { OfficeState } from '../engine/officeState.js';
import type { SeatOwner } from '../seatLaunch.js';
import { SEAT_MODELS, SEAT_OWNERS, seatAgent, TEAM_LEAD, teammateRequest } from '../seatLaunch.js';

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

/**
 * Fork: a room tag's launcher, shown when the room's owner is away (a present owner's
 * chat opens instead): pick a model, then the owner is brought in.
 */
export function SeatLauncher({ room, x, y, officeState, onClose }: SeatLauncherProps) {
  const owner = SEAT_OWNERS[room];
  const [model, setModel] = useState<ModelAlias>('opus');
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  if (!owner) return null;

  const leadOwner = TEAM_LEAD && SEAT_OWNERS[TEAM_LEAD.area];
  const leadId =
    owner.kind === 'teammate' && leadOwner
      ? seatAgent(leadOwner, officeState.characters.values())
      : undefined;
  const leadAway = owner.kind === 'teammate' && leadId === undefined;
  const modelName = SEAT_MODELS.find(([k]) => k === model)?.[1] ?? model;
  const launch = () => {
    if (owner.kind === 'session') {
      transport.send({
        type: 'resumeConversation',
        sessionId: owner.sessionId,
        directoryPath: owner.directoryPath,
      });
      setModelWhenIn(officeState, owner, model);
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
        <span>{owner.title} 띄우기</span>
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
          <div className="seat-launcher-models" role="radiogroup" aria-label="모델">
            {SEAT_MODELS.map(([k, name]) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={model === k}
                className={model === k ? 'on' : ''}
                onClick={() => setModel(k as ModelAlias)}
              >
                {name}
              </button>
            ))}
          </div>
          <p className="seat-launcher-note">
            {owner.kind === 'session'
              ? '마지막 대화를 이어서 띄우고 이 모델로 바꿔요.'
              : `${TEAM_LEAD?.name ?? '팀장'}에게 이 모델로 띄워 달라고 보내요.`}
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
function setModelWhenIn(officeState: OfficeState, owner: SeatOwner, model: ModelAlias): void {
  const started = Date.now();
  const timer = setInterval(() => {
    const agentId = seatAgent(owner, officeState.characters.values());
    if (agentId !== undefined) {
      clearInterval(timer);
      setTimeout(() => transport.send({ type: 'setAgentModel', agentId, model }), MODEL_SETTLE_MS);
    } else if (Date.now() - started > RESUME_WAIT_MS) {
      clearInterval(timer);
    }
  }, 1000);
}
