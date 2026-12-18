import { memo, useEffect, useState, useSyncExternalStore } from 'react';

import type { AgentDay } from '../../../core/src/messages.js';
import { translateKo } from '../i18n/ko.js';
import { isKoreanMode } from '../i18n/koreanMode.js';
import { transport } from '../transport/index.js';
import { dailyBoard, shortCount, spentTokens, workShares } from './dailyBoardStore.js';

const KOREAN = isKoreanMode();
function tr(text: string): string {
  return (KOREAN && translateKo(text)) || text;
}

/** Member colours on the share bar, in member order. */
const SHARE_COLORS = ['share-c0', 'share-c1', 'share-c2', 'share-c3', 'share-c4', 'share-c5'];

/**
 * A part's board of the day (fork feature), opened from the board in its room: the part's
 * tokens and tool calls today, each member's share of the work, and per member what it was
 * asked, the files it changed, what it ran and its last report.
 */
export const DailyBoard = memo(function DailyBoard() {
  const board = useSyncExternalStore(dailyBoard.subscribe, dailyBoard.snapshot);
  const [days, setDays] = useState<AgentDay[] | null>(null);

  useEffect(() => {
    if (!board) return;
    setDays(null);
    const ids = board.members.map((m) => m.agentId);
    const off = transport.onMessage((msg) => {
      if (msg.type === 'dailyDigest') setDays(msg.agents.filter((a) => ids.includes(a.agentId)));
    });
    transport.send({ type: 'requestDailyDigest', agentIds: ids });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      dailyBoard.close();
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      off();
      window.removeEventListener('keydown', onKey, true);
    };
  }, [board]);

  if (!board) return null;
  const byId = new Map((days ?? []).map((d) => [d.agentId, d]));
  const rows = board.members.map((m, i) => {
    const d = byId.get(m.agentId);
    return {
      ...m,
      day: d,
      tokens: d ? spentTokens(d.tokens) : 0,
      tools: d?.tools ?? 0,
      color: SHARE_COLORS[i % SHARE_COLORS.length],
    };
  });
  const shares = workShares(rows);
  const totalTokens = rows.reduce((n, r) => n + r.tokens, 0);
  const totalTools = rows.reduce((n, r) => n + r.tools, 0);
  const cacheRead = rows.reduce((n, r) => n + (r.day?.tokens.cacheRead ?? 0), 0);
  const today = new Date();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-8 bg-black/50"
      onClick={() => dailyBoard.close()}
    >
      <div
        className="vsc vsc-board"
        data-no-translate
        onClick={(e) => e.stopPropagation()}
        style={{ ['--part' as string]: board.color }}
      >
        <div className="vsc-head board-head">
          <span className="board-dot" />
          <span className="vsc-title">{board.label}</span>
          <span className="vsc-muted">
            {tr('Today')} {today.getMonth() + 1}/{today.getDate()}
          </span>
          <button
            type="button"
            className="vsc-close"
            onClick={() => dailyBoard.close()}
            aria-label={tr('Close')}
          >
            ×
          </button>
        </div>
        <div className="vsc-list board-body">
          {!days && <p className="vsc-muted">{tr('Loading…')}</p>}
          {days && (
            <>
              <div className="board-stats">
                <div className="board-stat">
                  <span className="board-stat-n">{shortCount(totalTokens)}</span>
                  <span className="vsc-muted">{tr('tokens today')}</span>
                  <span className="board-stat-sub">
                    {tr('cache reads')} {shortCount(cacheRead)}
                  </span>
                </div>
                <div className="board-stat">
                  <span className="board-stat-n">{totalTools}</span>
                  <span className="vsc-muted">{tr('tool calls')}</span>
                </div>
                <div className="board-stat">
                  <span className="board-stat-n">
                    {rows.filter((r) => r.tools > 0 || r.tokens > 0).length}/{rows.length}
                  </span>
                  <span className="vsc-muted">{tr('members at work')}</span>
                </div>
              </div>
              <div className="board-share">
                <div className="board-share-title vsc-muted">
                  {tr('Share of the work (tokens)')}
                </div>
                <div className="board-share-bar">
                  {rows.map((r) =>
                    (shares.get(r.agentId) ?? 0) > 0 ? (
                      <span
                        key={r.agentId}
                        className={`board-share-seg ${r.color}`}
                        style={{ width: `${(shares.get(r.agentId) ?? 0) * 100}%` }}
                        title={`${r.role ?? r.name} ${Math.round((shares.get(r.agentId) ?? 0) * 100)}%`}
                      />
                    ) : null,
                  )}
                </div>
                <div className="board-share-legend">
                  {rows.map((r) => (
                    <span key={r.agentId} className="board-legend-item">
                      <span className={`board-legend-dot ${r.color}`} />
                      {r.role ?? r.name} <b>{Math.round((shares.get(r.agentId) ?? 0) * 100)}%</b>
                    </span>
                  ))}
                </div>
              </div>
              <div className="board-cards">
                {rows.map((r) => (
                  <div key={r.agentId} className={`board-card ${r.tools ? '' : 'board-idle'}`}>
                    <div className="board-card-top">
                      <span className={`board-legend-dot ${r.color}`} />
                      <b>{r.role ?? r.name}</b>
                      {r.role && <span className="vsc-muted board-id">{r.name}</span>}
                      <span className="board-n">
                        {shortCount(r.tokens)} · {tr('tools')} {r.tools}
                      </span>
                    </div>
                    {!r.day || (!r.tools && !r.day.asks.length && !r.day.report) ? (
                      <p className="vsc-muted">{tr('Nothing recorded today')}</p>
                    ) : (
                      <>
                        {r.day.asks.length > 0 && (
                          <>
                            <h4>{tr('Asked to')}</h4>
                            <ul>
                              {r.day.asks.map((a, i) => (
                                <li key={i}>{a}</li>
                              ))}
                            </ul>
                          </>
                        )}
                        {r.day.files.length > 0 && (
                          <>
                            <h4>{tr('Files changed')}</h4>
                            <div className="board-chips">
                              {r.day.files.map((f) => (
                                <code key={f} className="md-code">
                                  {f}
                                </code>
                              ))}
                            </div>
                          </>
                        )}
                        {r.day.commands.length > 0 && (
                          <>
                            <h4>{tr('Ran')}</h4>
                            <ul>
                              {r.day.commands.map((c, i) => (
                                <li key={i}>{c}</li>
                              ))}
                            </ul>
                          </>
                        )}
                        {r.day.report && (
                          <>
                            <h4>{tr('Last report')}</h4>
                            <p className="board-report">{r.day.report}</p>
                          </>
                        )}
                      </>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
});
