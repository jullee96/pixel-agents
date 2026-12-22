import { useEffect, useState } from 'react';

import {
  modelCounts,
  modelKind,
  modelLabel,
  noteCatalog,
  noteRunningModels,
} from '../components/modelNames.js';
import type { OfficeState } from '../office/engine/officeState.js';
import { seatLabel } from '../office/seatLaunch.js';
import type { Character } from '../office/types.js';
import { transport } from '../transport/index.js';

/** How often the panel re-reads the office (statuses live in OfficeState, not React). */
const TEAM_PANEL_REFRESH_MS = 1000;
/** Fork: how often it re-asks each agent's model (the server reads its transcript's tail). */
const MODEL_REFRESH_MS = 30_000;

/** Fork: an agent's model as a small badge, coloured by kind (Fable, Opus, Sonnet, Haiku). */
function ModelBadge({ model, count }: { model: string; count?: number }) {
  return (
    <span className={`model-badge model-${modelKind(model)}`} title={model} data-no-translate>
      {modelLabel(model)}
      {count !== undefined && ` ×${count}`}
    </span>
  );
}

function statusOf(ch: Character): { label: string; dot: string } {
  if (ch.bubbleType === 'permission')
    return { label: 'Needs approval', dot: 'bg-status-permission' };
  if (ch.isActive) return { label: 'Working', dot: 'bg-status-active' };
  if (ch.bubbleType === 'waiting' && ch.waitingAwaitingInput)
    return { label: 'Waiting for input', dot: 'bg-status-permission' };
  if (ch.bubbleType === 'waiting') return { label: 'Done', dot: 'bg-status-success' };
  return { label: 'Idle', dot: 'bg-text-muted' };
}

function nameOf(ch: Character): string {
  return ch.agentName ?? ch.directoryName ?? `Agent ${ch.id}`;
}

type OnMenu = ((id: number, x: number, y: number) => void) | undefined;

function Row({
  ch,
  sessions,
  depth,
  model,
  onOpen,
  onMenu,
}: {
  ch: Character;
  sessions: OfficeState['agentSessions'];
  depth: 0 | 1;
  model?: string;
  onOpen: (id: number) => void;
  onMenu: OnMenu;
}) {
  const status = statusOf(ch);
  const label = seatLabel(ch, sessions);
  return (
    <button
      type="button"
      onClick={() => onOpen(ch.id)}
      onContextMenu={(e) => {
        if (!onMenu) return;
        e.preventDefault();
        onMenu(ch.id, e.clientX, e.clientY);
      }}
      className={`w-full flex items-center gap-8 pr-10 py-4 bg-transparent border-none rounded-none cursor-pointer text-left text-text hover:bg-btn-bg ${depth ? 'pl-24' : 'pl-10'}`}
    >
      <span className={`shrink-0 w-6 h-6 rounded-full ${status.dot}`} />
      <span className="flex-1 min-w-0 flex flex-col leading-tight">
        <span className="conversation-title text-sm overflow-hidden text-ellipsis whitespace-nowrap">
          {ch.isTeamLead && <span className="text-accent-bright">★ </span>}
          {label ? <span data-no-translate>{label}</span> : <span>{nameOf(ch)}</span>}
        </span>
        <span className="text-2xs text-text-muted overflow-hidden text-ellipsis whitespace-nowrap">
          {label && <span>{nameOf(ch)} · </span>}
          <span>{status.label}</span>
        </span>
      </span>
      {model && <ModelBadge model={model} />}
    </button>
  );
}

/**
 * The org chart at the top of the sidebar (fork feature): each Lead with its
 * Teammates, then the agents on their own, with roles and live status.
 * Pressing a row opens that agent's chat window.
 */
export function TeamPanel({
  officeState,
  agents,
  onOpenChat,
  onAgentMenu,
}: {
  officeState: OfficeState;
  agents: number[];
  onOpenChat: (agentId: number) => void;
  /** Fork: a right-click on a row opens that agent's menu. */
  onAgentMenu?: OnMenu;
}) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setTick((n) => n + 1), TEAM_PANEL_REFRESH_MS);
    return () => clearInterval(timer);
  }, []);

  // Fork: each agent's model (its last reply's), asked now and then.
  const [models, setModels] = useState<Record<number, string>>({});
  useEffect(
    () =>
      transport.onMessage((msg) => {
        if (msg.type !== 'agentModel') return;
        noteCatalog(msg.claudeModels);
        setModels((m) => (m[msg.agentId] === msg.model ? m : { ...m, [msg.agentId]: msg.model }));
      }),
    [],
  );
  const agentKey = agents.join(',');
  useEffect(() => {
    const ask = () =>
      agentKey
        .split(',')
        .filter(Boolean)
        .forEach((id) => transport.send({ type: 'requestAgentModel', agentId: Number(id) }));
    ask();
    const timer = setInterval(ask, MODEL_REFRESH_MS);
    return () => clearInterval(timer);
  }, [agentKey]);

  const chars = agents
    .map((id) => officeState.characters.get(id))
    .filter((ch): ch is Character => ch !== undefined && !ch.isSubagent);
  // Fork: the model menus label each kind with the version these agents run now.
  const runningKey = chars.map((ch) => models[ch.id] ?? '').join(',');
  useEffect(() => noteRunningModels(runningKey.split(',')), [runningKey]);
  if (chars.length === 0) return null;
  const leads = chars.filter((ch) => ch.isTeamLead);
  const inTeam = (ch: Character) =>
    ch.isTeamLead || (ch.leadAgentId !== undefined && leads.some((l) => l.id === ch.leadAgentId));
  const solo = chars.filter((ch) => !inTeam(ch));
  const counts = modelCounts(chars.map((ch) => models[ch.id] ?? ''));

  return (
    <section data-testid="team-panel" className="pb-6 border-b-2 border-border">
      <h3 className="m-0 pl-10 pr-8 pt-10 pb-4 text-2xs font-normal tracking-wider uppercase text-text-muted">
        Team status
      </h3>
      {counts.length > 0 && (
        <p className="m-0 pl-10 pr-8 pb-4 flex flex-wrap gap-4">
          {counts.map(([model, n]) => (
            <ModelBadge key={model} model={model} count={n} />
          ))}
        </p>
      )}
      {leads.map((lead) => (
        <div key={lead.id} className="mb-4">
          {lead.teamName && (
            <p className="m-0 pl-10 pt-2 text-2xs text-text-muted" data-no-translate>
              {lead.teamName}
            </p>
          )}
          <Row
            sessions={officeState.agentSessions}
            ch={lead}
            depth={0}
            model={models[lead.id]}
            onOpen={onOpenChat}
            onMenu={onAgentMenu}
          />
          {chars
            .filter((ch) => ch.leadAgentId === lead.id)
            .map((ch) => (
              <Row
                sessions={officeState.agentSessions}
                key={ch.id}
                ch={ch}
                depth={1}
                model={models[ch.id]}
                onOpen={onOpenChat}
                onMenu={onAgentMenu}
              />
            ))}
        </div>
      ))}
      {solo.length > 0 && leads.length > 0 && (
        <p className="m-0 pl-10 pt-4 text-2xs text-text-muted">Solo agents</p>
      )}
      {solo.map((ch) => (
        <Row
          sessions={officeState.agentSessions}
          key={ch.id}
          ch={ch}
          depth={0}
          model={models[ch.id]}
          onOpen={onOpenChat}
          onMenu={onAgentMenu}
        />
      ))}
    </section>
  );
}
