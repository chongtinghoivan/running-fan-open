import { useRef, useState } from 'react';
import { buildHktDateList, toGrid, hktCurrentYear, hktToday } from '../lib/dates.js';
import { dayState } from '../lib/store.js';

// Square colours. Deliberate inversion: LIGHTER = target met = positive energy.
export const SQUARE_STATES = {
  none: '#2b2b2b',      // dark neutral (no run)
  started: '#0f5132',   // DARKER green (started, not met)
  met: '#39d353',       // LIGHTER green (target met, the win)
  future: 'transparent',// days after today
};

const STATE_LABEL = {
  none: 'no run',
  started: 'on the way',
  met: 'target met',
  future: 'upcoming',
};

// 'YYYY-MM-DD' -> 'DD-MM'
function fmtDM(d) {
  return d.slice(8, 10) + '-' + d.slice(5, 7);
}

export default function ContributionGrid({ runs, fallbackTarget, year }) {
  const currentYear = hktCurrentYear();
  const today = hktToday();
  const upTo = year < currentYear ? `${year}-12-31` : today;
  const days = buildHktDateList(year, upTo);
  const { cells } = toGrid(days);

  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));

  const wrapRef = useRef(null);
  const [tip, setTip] = useState(null); // { date, steps, target, state, x, y, below, pinned }

  function tipData(cell) {
    const r = runs[cell.date];
    const state = cell.date > today ? 'future' : dayState(r, fallbackTarget);
    return {
      date: cell.date,
      steps: r?.steps ?? 0,
      target: r?.target ?? fallbackTarget,
      state,
    };
  }

  function place(e, data, pinned) {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const r = wrap.getBoundingClientRect();
    const x = Math.min(Math.max(e.clientX - r.left, 56), Math.max(r.width - 56, 56));
    const rawY = e.clientY - r.top;
    const below = rawY < 44;
    setTip({ ...data, x, y: below ? rawY + 22 : rawY - 10, below, pinned });
  }

  return (
    <div
      className="rf-graph"
      ref={wrapRef}
      onMouseLeave={() => setTip((t) => (t && !t.pinned ? null : t))}
    >
      <div className="rf-graph-scroll">
        <div className="rf-graph-body">
          <div className="rf-graph-weekdays">
            {['Mon', '', 'Wed', '', 'Fri', '', 'Sun'].map((w, i) => (
              <span key={i} className="rf-weekday">{w}</span>
            ))}
          </div>
          <div
            className="rf-graph-heat"
            onClick={(e) => {
              if (!e.target.closest('.rf-square')) {
                setTip((t) => (t && t.pinned ? null : t));
              }
            }}
          >
            {weeks.map((week, wIdx) => (
              <div className="rf-graph-col" key={wIdx}>
                {week.map((cell, rIdx) => {
                  if (cell === null) return <span key={rIdx} className="rf-square rf-blank" />;
                  const d = tipData(cell);
                  const interactive = d.state !== 'future';
                  return (
                    <span
                      key={rIdx}
                      className={`rf-square rf-${d.state}${interactive ? ' rf-square-live' : ''}`}
                      style={{ backgroundColor: SQUARE_STATES[d.state] }}
                      onPointerEnter={(e) => {
                        if (e.pointerType === 'mouse' && interactive) place(e, d, false);
                      }}
                      onPointerMove={(e) => {
                        if (e.pointerType === 'mouse' && interactive && !(tip && tip.pinned)) place(e, d, false);
                      }}
                      onPointerDown={(e) => {
                        if (e.pointerType === 'mouse' || !interactive) return;
                        // Touch: tap pins the tooltip; tapping the same square unpins it.
                        if (tip && tip.pinned && tip.date === d.date) {
                          setTip(null);
                        } else {
                          place(e, d, true);
                        }
                      }}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      {tip && (
        <div
          className={`rf-tip${tip.below ? ' rf-tip-below' : ''}`}
          style={{ left: tip.x, top: tip.y }}
          role="tooltip"
        >
          {fmtDM(tip.date)} · {tip.steps.toLocaleString()} / {tip.target.toLocaleString()} · {STATE_LABEL[tip.state]}
        </div>
      )}

      <div className="rf-graph-legend">
        <span>Less</span>
        <span className="rf-square rf-legend" style={{ backgroundColor: SQUARE_STATES.none }} />
        <span className="rf-square rf-legend" style={{ backgroundColor: SQUARE_STATES.started }} />
        <span className="rf-square rf-legend" style={{ backgroundColor: SQUARE_STATES.met }} />
        <span>More</span>
        <span className="rf-legend-note">Darker = started · Lighter = target met · hover/tap a square for its date</span>
      </div>
    </div>
  );
}
