import { getDateRange, getTodayString } from './dateUtils';
import { dayValue, dayGoalOf, isWeekly } from './streakUtils';

// Per-day colour levels (0–4) for a 12×31 year grid, for one habit or many.
// A habit's day scores its share of the daily goal (capped at 1); weekly
// habits score 1 on days with any activity and are left out on idle days,
// since a weekly habit doesn't have to happen every day. Level 4 means every
// habit that counted that day was fully done.
export const levelOf = (score) =>
  score >= 1 ? 4 : score >= 0.66 ? 3 : score >= 0.33 ? 2 : score > 0 ? 1 : 0;

export const yearLevels = (streaks, year, today = getTodayString()) => {
  const out = new Map();
  const yStart = `${year}-01-01`;
  const yEnd = `${year}-12-31` < today ? `${year}-12-31` : today;
  const first = streaks.map(s => s.startDate).filter(Boolean).sort()[0];
  if (!first || yStart > today) return out;
  const from = first > yStart ? first : yStart;
  if (from > yEnd) return out;

  for (const d of getDateRange(from, yEnd)) {
    const items = [];
    let sum = 0, n = 0;
    for (const s of streaks) {
      if (s.startDate > d) continue;
      const value = dayValue(s, s.completions?.[d]);
      const weekly = isWeekly(s);
      const goal = dayGoalOf(s);
      items.push({ id: s.id, name: s.name, value, goal, multi: !!s.multi, weekly, done: value >= goal });
      if (weekly && value === 0) continue;
      sum += Math.min(1, value / goal);
      n++;
    }
    if (items.length === 0) continue;
    // Today stays blank until something's logged, rather than showing as a miss.
    const level = n ? levelOf(sum / n) : 0;
    out.set(d, { level, items, pending: d === today && level === 0 });
  }
  return out;
};
