import { formatDate, getDateRange, getTodayString, parseDate } from './dateUtils';

// Made-up streaks for trying out views locally (dev builds only, via ?demo).

// Small seeded PRNG so the demo looks the same on every reload.
const rng = (seed) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

const at = (dateStr, hour, rand) => {
  const d = parseDate(dateStr);
  d.setHours(hour, Math.floor(rand() * 60));
  return d;
};

const NOTES = [
  'Felt great today', 'Rough day but did it anyway', 'Did it on the train',
  'Traveling — hotel gym', 'New personal best!', 'Late but done', 'With friends',
];

const make = (id, name, startDate, opts, rand) => {
  const { multi = false, goal = 1, period = 'day', p = 0.85, hour = 20, slump = null, ramp = 0 } = opts;
  const today = getTodayString();
  const completions = {};
  const days = getDateRange(startDate, today);
  days.forEach((d, i) => {
    let prob = p + ramp * (i / days.length - 0.5);
    if (slump && d >= slump[0] && d <= slump[1]) prob *= 0.3;
    const wd = parseDate(d).getDay();
    if (opts.weekend && (wd === 0 || wd === 6)) prob = Math.min(1, prob + 0.25);
    if (rand() > prob) return;
    const late = rand() < 0.12; // some days get filled in afterwards
    const ts = late ? at(formatDate(new Date(parseDate(d).getTime() + 86400000)), 9, rand)
      : at(d, Math.max(0, Math.min(23, Math.round(hour + (rand() - 0.5) * 4))), rand);
    const entry = { completed: true, note: rand() < 0.03 ? NOTES[Math.floor(rand() * NOTES.length)] : '', timestamp: ts };
    if (multi) {
      const count = Math.max(1, Math.round(goal * (0.6 + rand() * 0.8)));
      entry.count = count;
      entry.completed = period === 'week' ? true : count >= goal;
    }
    completions[d] = entry;
  });
  return { id, name, startDate, multi, goal, period, completions };
};

export const demoStreaks = () => {
  const rand = rng(42);
  return [
    make('d1', 'Meditate', '2025-11-20', { p: 0.9, hour: 7 }, rand),
    make('d2', 'Read 20 pages', '2025-12-01', { p: 0.75, hour: 22, slump: ['2026-06-10', '2026-07-05'] }, rand),
    make('d3', 'Water', '2026-01-05', { multi: true, goal: 8, p: 0.95, hour: 21 }, rand),
    make('d4', 'Run', '2026-02-01', { period: 'week', goal: 3, p: 0.5, hour: 18, weekend: true }, rand),
    make('d5', 'Floss', '2026-03-15', { p: 0.6, hour: 23, ramp: 0.5 }, rand),
    make('d6', 'Push-ups', '2026-05-01', { multi: true, period: 'week', goal: 100, p: 0.6, hour: 19 }, rand),
  ];
};
