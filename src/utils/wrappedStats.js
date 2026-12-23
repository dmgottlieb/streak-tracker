import { formatDate, parseDate, getDateRange, getTodayString } from './dateUtils';
import {
  dayValue, isDayDone, isWeekly, goalOf, weekStartOf, weekTotal, calculateStreak, countOf,
} from './streakUtils';
import { yearLevels } from './yearGrid';

// Year-in-review statistics. Everything here is computed from the same
// completion data and the same "done" rules as the main app and the history
// view, so the numbers agree with what those show.

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];

// Lally et al. (2009): on average a behaviour took 66 days to become automatic.
export const AUTOMATIC_DAYS = 66;

const addDays = (dateStr, n) => {
  const d = parseDate(dateStr);
  d.setDate(d.getDate() + n);
  return formatDate(d);
};

const maxStr = (a, b) => (a > b ? a : b);
const minStr = (a, b) => (a < b ? a : b);
const ratio = (a, b) => (b > 0 ? a / b : 0);

// Firestore Timestamp, Date, {seconds}, or ISO string → Date (or null).
const toDate = (ts) => {
  if (!ts) return null;
  if (typeof ts.toDate === 'function') return ts.toDate();
  if (ts instanceof Date) return ts;
  if (typeof ts.seconds === 'number') return new Date(ts.seconds * 1000);
  if (typeof ts === 'string') {
    const d = new Date(ts);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
};

// Years that have any tracked days, newest first.
export const wrappedYears = (streaks, today = getTodayString()) => {
  const starts = streaks.map(s => s.startDate).filter(Boolean);
  if (starts.length === 0) return [];
  const first = Number(starts.reduce(minStr).slice(0, 4));
  const last = Number(today.slice(0, 4));
  const years = [];
  for (let y = last; y >= first; y--) years.push(y);
  return years;
};

// Longest run of `true` in a list of {key, ok} items, restricted to runs that
// end on or after `notBefore`. Returns {length, from, to}.
const longestRun = (items, notBefore) => {
  let best = { length: 0, from: null, to: null };
  let run = 0, from = null;
  const close = (to) => {
    if (run > best.length && to >= notBefore) best = { length: run, from, to };
  };
  items.forEach((item, i) => {
    if (item.ok) {
      if (run === 0) from = item.key;
      run++;
      if (i === items.length - 1) close(item.key);
    } else {
      if (run > 0) close(items[i - 1].key);
      run = 0;
    }
  });
  return best;
};

// Days a daily streak could have been done in [from, to]. Today only counts
// once it's done, so an in-progress day is never a miss.
const eligibleDays = (streak, from, to, today) =>
  getDateRange(from, to).filter(d => d !== today || isDayDone(streak, streak.completions?.[d]));

const analyzeDaily = (streak, yStart, yEnd, today) => {
  const c = streak.completions || {};
  const goal = goalOf(streak);
  const from = maxStr(streak.startDate, yStart);
  const days = eligibleDays(streak, from, yEnd, today);
  const done = days.map(d => isDayDone(streak, c[d]));

  const doneByWeekday = Array(7).fill(0), eligByWeekday = Array(7).fill(0);
  const doneByMonth = Array(12).fill(0), eligByMonth = Array(12).fill(0);
  days.forEach((d, i) => {
    const wd = parseDate(d).getDay();
    const m = Number(d.slice(5, 7)) - 1;
    eligByWeekday[wd]++; eligByMonth[m]++;
    if (done[i]) { doneByWeekday[wd]++; doneByMonth[m]++; }
  });

  // Gaps (runs of missed days). A gap that's followed by a done day is a comeback.
  const gaps = [];
  let gap = 0;
  done.forEach((ok) => {
    if (!ok) gap++;
    else if (gap > 0) { gaps.push(gap); gap = 0; }
  });
  const openGap = gap; // still missing as of the latest day

  const history = eligibleDays(streak, streak.startDate, yEnd, today)
    .map(d => ({ key: d, ok: isDayDone(streak, c[d]) }));
  const longest = longestRun(history, yStart);

  const half = (months) => {
    const e = months.reduce((s, m) => s + eligByMonth[m], 0);
    const dn = months.reduce((s, m) => s + doneByMonth[m], 0);
    return { eligible: e, rate: ratio(dn, e) };
  };

  // Counted streaks: reps, best day, days past goal.
  let reps = 0, best = { date: null, count: 0 }, overGoal = 0, nearGoal = 0;
  if (streak.multi) {
    for (const d of getDateRange(from, yEnd)) {
      const n = countOf(c[d]);
      reps += n;
      if (n > best.count) best = { date: d, count: n };
      if (n > goal) overGoal++;
      if (n >= Math.ceil(goal * 0.8)) nearGoal++;
    }
  } else {
    reps = done.filter(Boolean).length;
  }

  const lifetimeDone = history.filter(h => h.ok).length;

  return {
    kind: 'day',
    eligible: days.length,
    done: done.filter(Boolean).length,
    rate: ratio(done.filter(Boolean).length, days.length),
    doneByWeekday, eligByWeekday, doneByMonth, eligByMonth,
    comebacks: gaps.length,
    oneDayGaps: gaps.filter(g => g === 1).length,
    longestGap: Math.max(0, ...gaps, openGap),
    openGap,
    longest,
    h1: half([0, 1, 2, 3, 4, 5]),
    h2: half([6, 7, 8, 9, 10, 11]),
    reps, best, overGoal, nearGoal,
    lifetimeDone,
  };
};

const analyzeWeekly = (streak, yStart, yEnd, today) => {
  const c = streak.completions || {};
  const goal = goalOf(streak);
  const from = maxStr(streak.startDate, yStart);
  const thisWeek = weekStartOf(today);
  const firstWeek = weekStartOf(streak.startDate);

  // Weeks, oldest first, using the app's rules: the week in progress only
  // counts once met, and an unmet partial first week is skipped.
  const weeksFrom = (start) => {
    const out = [];
    for (let w = weekStartOf(start); w <= weekStartOf(yEnd); w = addDays(w, 7)) {
      const total = weekTotal(streak, w, c);
      const met = total >= goal;
      if (!met && (w === thisWeek || (w === firstWeek && streak.startDate !== w))) continue;
      out.push({ key: w, ok: met, total });
    }
    return out;
  };

  const weeks = weeksFrom(from);
  const history = weeksFrom(streak.startDate);
  let reps = 0, activeDays = 0;
  for (const d of getDateRange(from, yEnd)) {
    const v = dayValue(streak, c[d]);
    reps += v;
    if (v > 0) activeDays++;
  }
  const met = weeks.filter(w => w.ok).length;
  const bestWeek = weeks.reduce((b, w) => (w.total > b.total ? w : b), { key: null, total: 0 });

  return {
    kind: 'week',
    eligible: weeks.length,
    done: met,
    rate: ratio(met, weeks.length),
    overGoal: weeks.filter(w => w.total > goal).length,
    longest: longestRun(history, yStart),
    reps, activeDays, bestWeek,
    lifetimeDone: history.filter(h => h.ok).length,
  };
};

// Per-day roll-up across all habits for [yStart, yEnd].
const rollUp = (streaks, yStart, yEnd, today) => {
  const daily = streaks.filter(s => !isWeekly(s));
  const first = streaks.map(s => s.startDate).reduce(minStr, '9999-99-99');
  const from = maxStr(first, yStart);
  if (from > yEnd) return null;

  const days = [];
  for (const d of getDateRange(from, yEnd)) {
    const activeDaily = daily.filter(s => s.startDate <= d);
    const doneDaily = activeDaily.filter(s => isDayDone(s, s.completions?.[d])).length;
    const any = streaks.some(s => s.startDate <= d && dayValue(s, s.completions?.[d]) > 0);
    const frac = activeDaily.length ? doneDaily / activeDaily.length : (any ? 1 : 0);
    const perfect = activeDaily.length > 0 && doneDaily === activeDaily.length;
    const inProgress = d === today && !perfect;
    days.push({ date: d, frac, any, perfect, inProgress, done: doneDaily, of: activeDaily.length });
  }

  const counted = days.filter(d => !d.inProgress);
  const byWeekday = Array.from({ length: 7 }, () => ({ sum: 0, n: 0 }));
  const byMonth = Array.from({ length: 12 }, () => ({ sum: 0, n: 0 }));
  counted.forEach(d => {
    const wd = parseDate(d.date).getDay();
    const m = Number(d.date.slice(5, 7)) - 1;
    byWeekday[wd].sum += d.frac; byWeekday[wd].n++;
    byMonth[m].sum += d.frac; byMonth[m].n++;
  });

  return {
    days,
    elapsed: counted.length,
    tracked: days.length,
    showUpDays: days.filter(d => d.any).length,
    perfectDays: days.filter(d => d.perfect).length,
    perfectRun: longestRun(counted.map(d => ({ key: d.date, ok: d.perfect })), yStart),
    showUpRun: longestRun(counted.map(d => ({ key: d.date, ok: d.any })), yStart),
    weekday: byWeekday.map(w => ratio(w.sum, w.n)),
    month: byMonth.map(m => (m.n >= 7 ? ratio(m.sum, m.n) : null)),
    avgFrac: ratio(counted.reduce((s, d) => s + d.frac, 0), counted.length),
  };
};

// Check-ins: habit-days with any activity (a counted habit's day counts once,
// however many reps it had; reps are reported separately).
const sumCheckins = (streaks, yStart, yEnd) => {
  let total = 0;
  for (const s of streaks) {
    for (const [d, comp] of Object.entries(s.completions || {})) {
      if (d >= yStart && d <= yEnd && d >= s.startDate && dayValue(s, comp) > 0) total++;
    }
  }
  return total;
};

// When check-ins happened. A day's timestamp is when it was last edited, so
// only same-day edits say anything about time of day; later ones were
// filled in after the fact.
const timing = (streaks, yStart, yEnd) => {
  const hours = Array(24).fill(0);
  const minutes = [];
  let backfilled = 0;
  for (const s of streaks) {
    for (const [d, comp] of Object.entries(s.completions || {})) {
      if (d < yStart || d > yEnd || dayValue(s, comp) === 0) continue;
      const t = toDate(comp.timestamp);
      if (!t) continue;
      const td = formatDate(t);
      if (td === d) {
        hours[t.getHours()]++;
        minutes.push(t.getHours() * 60 + t.getMinutes());
      } else if (td > d) {
        backfilled++;
      }
    }
  }
  minutes.sort((a, b) => a - b);
  const median = minutes.length ? minutes[Math.floor(minutes.length / 2)] : null;
  const share = (from, to) => ratio(hours.slice(from, to).reduce((a, b) => a + b, 0), minutes.length);
  return {
    hours, logged: minutes.length, median, backfilled,
    morningShare: share(5, 12), eveningShare: share(20, 24) + share(0, 3),
    peakHour: minutes.length ? hours.indexOf(Math.max(...hours)) : null,
  };
};

const notesIn = (streaks, yStart, yEnd) => {
  const notes = [];
  for (const s of streaks) {
    for (const [d, comp] of Object.entries(s.completions || {})) {
      if (d >= yStart && d <= yEnd && comp?.note?.trim()) {
        notes.push({ date: d, streak: s.name, note: comp.note.trim() });
      }
    }
  }
  return notes.sort((a, b) => a.date.localeCompare(b.date));
};

const pickPersona = (ctx) => {
  const { overall, roll, time, habits: perHabit, comebacks, bounceRate, improved } = ctx;
  const weekendRate = (roll.weekday[0] + roll.weekday[6]) / 2;
  const weekdayRate = roll.weekday.slice(1, 6).reduce((a, b) => a + b, 0) / 5;
  const cands = [];
  const add = (score, name, emoji, line) => cands.push({ score, name, emoji, line });

  if (overall.rate >= 0.85 && overall.eligible >= 30) {
    add(overall.rate * 1.2, 'The Metronome', '🎯',
      `You hit ${Math.round(overall.rate * 100)}% of everything you set out to do. Clockwork.`);
  }
  if (comebacks >= 5 && bounceRate >= 0.6) {
    add(bounceRate, 'The Comeback Kid', '🔁',
      `You restarted a habit ${comebacks} times this year, and ${Math.round(bounceRate * 100)}% of those comebacks came the very next day.`);
  }
  if (time.logged >= 30 && time.eveningShare >= 0.5) {
    add(time.eveningShare * 0.9, 'The Night Owl', '🦉',
      `${Math.round(time.eveningShare * 100)}% of your same-day check-ins came after 8 pm.`);
  }
  if (time.logged >= 30 && time.morningShare >= 0.5) {
    add(time.morningShare * 0.9, 'The Early Bird', '🐦',
      `${Math.round(time.morningShare * 100)}% of your same-day check-ins came before noon.`);
  }
  if (weekdayRate > 0 && weekendRate / weekdayRate >= 1.15) {
    add(Math.min(1, weekendRate / weekdayRate - 0.4), 'The Weekend Warrior', '🏖️',
      `You were ${Math.round((weekendRate / weekdayRate - 1) * 100)}% more consistent on weekends than weekdays.`);
  }
  if (weekendRate > 0 && weekdayRate / weekendRate >= 1.15) {
    add(Math.min(1, weekdayRate / weekendRate - 0.4), 'The Weekday Workhorse', '💼',
      `Your habits run on a work schedule: ${Math.round((weekdayRate / weekendRate - 1) * 100)}% more consistent Monday to Friday.`);
  }
  if (improved && improved.gain >= 0.15) {
    add(0.5 + improved.gain, 'The Late Bloomer', '🌱',
      `${improved.name} went from ${Math.round(improved.h1 * 100)}% in the first half to ${Math.round(improved.h2 * 100)}% in the second.`);
  }
  if (perHabit.length >= 6) {
    add(0.55, 'The Collector', '🗂️', `You kept ${perHabit.length} different habits going this year.`);
  }
  add(0.4, 'The Steady Builder', '🧱',
    `${overall.checkins.toLocaleString()} check-ins, one at a time. That's how habits get built.`);

  cands.sort((a, b) => b.score - a.score);
  return { ...cands[0], traits: cands.slice(1, 4).filter(c => c.name !== 'The Steady Builder') };
};

export const computeWrapped = (streaks, year, today = getTodayString()) => {
  const yStart = `${year}-01-01`;
  const yEnd = minStr(`${year}-12-31`, today);
  const live = streaks.filter(s => s.startDate && s.startDate <= yEnd);
  if (live.length === 0 || yStart > today) return null;

  const roll = rollUp(live, yStart, yEnd, today);
  if (!roll) return null;

  const perHabit = live.map(s => {
    const a = isWeekly(s) ? analyzeWeekly(s, yStart, yEnd, today) : analyzeDaily(s, yStart, yEnd, today);
    return {
      id: s.id, name: s.name, multi: !!s.multi, goal: goalOf(s), weekly: isWeekly(s),
      startDate: s.startDate, startedThisYear: s.startDate >= yStart,
      current: yEnd === today ? calculateStreak(s) : 0,
      ...a,
    };
  }).filter(h => h.eligible > 0 || h.reps > 0);

  const daily = perHabit.filter(h => !h.weekly);
  const weekly = perHabit.filter(h => h.weekly);
  const eligible = perHabit.reduce((s, h) => s + h.eligible, 0);
  const done = perHabit.reduce((s, h) => s + h.done, 0);
  const checkins = sumCheckins(live, yStart, yEnd);
  const overall = { eligible, done, rate: ratio(done, eligible), checkins };

  const comebacks = daily.reduce((s, h) => s + h.comebacks, 0);
  const oneDayGaps = daily.reduce((s, h) => s + h.oneDayGaps, 0);
  const bounceRate = ratio(oneDayGaps, comebacks);

  const byLongest = (list) => list.reduce((b, h) => (h.longest.length > (b?.longest.length ?? 0) ? h : b), null);
  const longestDaily = byLongest(daily);
  const longestWeekly = byLongest(weekly);

  // Most consistent habit, needing enough history to mean something.
  const mvp = perHabit
    .filter(h => h.eligible >= (h.weekly ? 4 : 21))
    .sort((a, b) => b.rate - a.rate || b.eligible - a.eligible)[0] || null;

  const improved = daily
    .filter(h => h.h1.eligible >= 30 && h.h2.eligible >= 30)
    .map(h => ({ name: h.name, h1: h.h1.rate, h2: h.h2.rate, gain: h.h2.rate - h.h1.rate }))
    .sort((a, b) => b.gain - a.gain)[0] || null;

  const time = timing(live, yStart, yEnd);
  const notes = notesIn(live, yStart, yEnd);

  const counted = perHabit.filter(h => h.multi && h.reps > 0).sort((a, b) => b.reps - a.reps);

  const bestWeekday = roll.weekday.indexOf(Math.max(...roll.weekday));
  const monthsWithData = roll.month.map((v, i) => ({ i, v })).filter(m => m.v !== null);
  const bestMonth = monthsWithData.length ? monthsWithData.reduce((b, m) => (m.v > b.v ? m : b)) : null;

  // Habits with enough done days to be past the average "automatic" point.
  const automatic = perHabit.filter(h => !h.weekly && h.lifetimeDone >= AUTOMATIC_DAYS);

  // Compare with the previous year only if there's enough of it to compare.
  const prevStart = `${year - 1}-01-01`, prevEnd = `${year - 1}-12-31`;
  const prevRoll = rollUp(live.filter(s => s.startDate <= prevEnd), prevStart, prevEnd, today);
  const prev = prevRoll && prevRoll.elapsed >= 28
    ? { showUpDays: prevRoll.showUpDays, checkins: sumCheckins(live, prevStart, prevEnd), avgFrac: prevRoll.avgFrac }
    : null;

  const lifetime = live.reduce((s, h) => s + sumCheckins([h], h.startDate, today), 0);
  const carrying = perHabit.filter(h => h.current > 0).sort((a, b) => b.current - a.current);

  const result = {
    year, yStart, yEnd, partialYear: yEnd < `${year}-12-31`, today,
    habits: perHabit, daily, weekly, overall, roll,
    comebacks, bounceRate,
    longestGap: Math.max(0, ...daily.map(h => h.longestGap)),
    longestDaily, longestWeekly, mvp, improved, time, notes, counted,
    bestWeekday, bestMonth, automatic, prev, lifetime, carrying,
    newHabits: perHabit.filter(h => h.startedThisYear),
    levels: yearLevels(live, year, today),
  };
  result.persona = pickPersona({ ...result });
  return result;
};
