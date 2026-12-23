import { useMemo, useState } from 'react';
import { getTodayString, parseDate } from '../utils/dateUtils';
import { yearLevels } from '../utils/yearGrid';
import { isWeekly } from '../utils/streakUtils';
import { wrappedYears } from '../utils/wrappedStats';
import YearGrid from './YearGrid';

const longDate = (d) =>
  parseDate(d).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

// The whole year at a glance, for every habit together or one at a time.
// Tap a day to see what got done.
export default function YearModal({ streaks, onClose }) {
  const years = useMemo(() => wrappedYears(streaks), [streaks]);
  const [pickedYear, setYear] = useState(null);
  const year = pickedYear ?? years[0] ?? new Date().getFullYear();
  const [habitId, setHabitId] = useState('all');
  const [selected, setSelected] = useState(null);

  const shown = useMemo(
    () => (habitId === 'all' ? streaks : streaks.filter(s => s.id === habitId)),
    [streaks, habitId],
  );
  const levels = useMemo(() => yearLevels(shown, year), [shown, year]);

  const summary = useMemo(() => {
    const today = getTodayString();
    const cells = [...levels.entries()].filter(([d, c]) => !(d === today && c.pending));
    const active = cells.filter(([, c]) => c.items.some(i => i.value > 0)).length;
    const full = cells.filter(([, c]) => c.level === 4).length;
    return { days: cells.length, active, full };
  }, [levels]);

  const single = habitId !== 'all' ? shown[0] : null;
  const yearIdx = years.indexOf(year);
  const day = selected && levels.get(selected);

  const pick = (id) => { setHabitId(id); setSelected(null); };
  const changeYear = (delta) => {
    const next = years[yearIdx - delta];
    if (next) { setYear(next); setSelected(null); }
  };

  return (
    <div className="modal-overlay calendar-overlay" onClick={onClose}>
      <div className="modal year-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Year view</h2>
          <button onClick={onClose} className="modal-close">&times;</button>
        </div>
        <div className="modal-body">
          <div className="calendar-header">
            <button onClick={() => changeYear(-1)} className="btn btn-small" disabled={yearIdx >= years.length - 1}>←</button>
            <h3>{year}</h3>
            <button onClick={() => changeYear(1)} className="btn btn-small" disabled={yearIdx <= 0}>→</button>
          </div>

          <div className="year-chips">
            <button className={habitId === 'all' ? 'on' : ''} onClick={() => pick('all')}>All habits</button>
            {streaks.map(s => (
              <button key={s.id} className={habitId === s.id ? 'on' : ''} onClick={() => pick(s.id)}>{s.name}</button>
            ))}
          </div>

          <YearGrid year={year} levels={levels} selected={selected} onSelect={setSelected} />

          <div className="year-detail">
            {day ? (
              <>
                <p className="action-status"><strong>{longDate(selected)}</strong></p>
                <ul className="year-day-list">
                  {day.items.map(i => (
                    <li key={i.id} className={i.done ? 'done' : i.value > 0 ? 'partial' : ''}>
                      <span>{i.name}</span>
                      <span>
                        {i.multi ? `${i.value}${i.weekly ? '' : `/${i.goal}`}` : i.done ? '✓' : i.weekly ? '–' : '✗'}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="year-summary">
                {single && !isWeekly(single) ? (
                  <>Done on <strong>{summary.full}</strong> of {summary.days} days</>
                ) : single ? (
                  <>Active on <strong>{summary.active}</strong> of {summary.days} days</>
                ) : (
                  <>Showed up <strong>{summary.active}</strong> of {summary.days} days · <strong>{summary.full}</strong> with everything done</>
                )}
                <span className="action-status hint"> Tap a day for details.</span>
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
