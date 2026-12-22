import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toBlob } from 'html-to-image';
import { parseDate } from '../utils/dateUtils';
import { computeWrapped, wrappedYears, WEEKDAYS, MONTHS, AUTOMATIC_DAYS } from '../utils/wrappedStats';
import YearGrid from './YearGrid';
import './Wrapped.css';

const pct = (x) => `${Math.round(x * 100)}%`;
const fmt = (n) => n.toLocaleString();
const plural = (n, one, many = `${one}s`) => `${fmt(n)} ${n === 1 ? one : many}`;
// Dates outside the year being wrapped include their year (a streak that
// began in 2023 shouldn't read as this May).
const shortDate = (d, year) => parseDate(d).toLocaleDateString(undefined,
  Number(d.slice(0, 4)) === year ? { month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' });
const unitOf = (h, n) => (h.weekly ? (n === 1 ? 'week' : 'weeks') : (n === 1 ? 'day' : 'days'));
const hourLabel = (h) => (h === 0 ? '12am' : h < 12 ? `${h}am` : h === 12 ? '12pm' : `${h - 12}pm`);
const clock = (mins) => {
  const h = Math.floor(mins / 60), m = String(mins % 60).padStart(2, '0');
  return `${h % 12 || 12}:${m} ${h < 12 ? 'am' : 'pm'}`;
};

// Animates 0 → target while `active`.
function CountUp({ to, active, decimals = 0, suffix = '' }) {
  const [v, setV] = useState(active ? 0 : to);
  useEffect(() => {
    if (!active) return undefined;
    let raf;
    const start = performance.now();
    const dur = Math.min(1400, 500 + to * 2);
    const tick = (t) => {
      const k = Math.min(1, (t - start) / dur);
      setV(to * (1 - Math.pow(1 - k, 3)));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, active]);
  return <>{decimals ? v.toFixed(decimals) : fmt(Math.round(v))}{suffix}</>;
}

function Bars({ values, labels, highlight, format = pct }) {
  const max = Math.max(...values.filter(v => v !== null), 0.0001);
  return (
    <div className="w-bars">
      {values.map((v, i) => (
        <div key={i} className={`w-bar ${i === highlight ? 'hi' : ''}`}>
          <div className="w-bar-track">
            <div className="w-bar-fill" style={{ height: `${v === null ? 0 : (v / max) * 100}%`, animationDelay: `${i * 50}ms` }} />
          </div>
          <span className="w-bar-label">{labels[i]}</span>
          {i === highlight && v !== null && <span className="w-bar-value">{format(v)}</span>}
        </div>
      ))}
    </div>
  );
}

function HabitBars({ habits }) {
  return (
    <div className="w-hbars">
      {habits.map((h, i) => (
        <div className="w-hbar" key={h.id} style={{ animationDelay: `${i * 90}ms` }}>
          <div className="w-hbar-top">
            <span className="w-hbar-name">{h.name}</span>
            <span className="w-hbar-val">{pct(h.rate)} <small>of {h.weekly ? 'weeks' : 'days'}</small></span>
          </div>
          <div className="w-hbar-track"><div className="w-hbar-fill" style={{ width: pct(h.rate) }} /></div>
        </div>
      ))}
    </div>
  );
}

// Each slide: { key, theme, render(active) }. Slides whose data doesn't exist are skipped.
const buildSlides = (w, ctx) => {
  const { years, year, setYear, userName } = ctx;
  const S = [];
  const soFar = w.partialYear ? ' so far' : '';
  const next = w.year + 1;

  S.push({
    key: 'intro', theme: 't-intro',
    render: () => (
      <>
        <p className="w-kicker">{userName ? `${userName.split(' ')[0]}'s` : 'Your'}</p>
        <h1 className="w-mega">{w.year}<br />Wrapped</h1>
        <p className="w-sub">{plural(w.habits.length, 'habit')}. {plural(w.roll.elapsed, 'day')}{soFar}. Let's see how it went.</p>
        {years.length > 1 && (
          <div className="w-years" onClick={(e) => e.stopPropagation()}>
            {years.map(y => (
              <button key={y} className={y === year ? 'on' : ''} onClick={() => setYear(y)}>{y}</button>
            ))}
          </div>
        )}
        <p className="w-hint">Tap to continue →</p>
      </>
    ),
  });

  S.push({
    key: 'showup', theme: 't-blue',
    render: (a) => {
      const delta = w.prev ? w.roll.showUpDays - w.prev.showUpDays : 0;
      return (
        <>
          <p className="w-kicker">You showed up on</p>
          <p className="w-huge"><CountUp to={w.roll.showUpDays} active={a} /></p>
          <p className="w-lead">days{soFar} this year</p>
          <p className="w-sub">
            That's {pct(w.roll.showUpDays / Math.max(1, w.roll.tracked))} of the days you were tracking,
            with at least one habit checked off.
          </p>
          {delta > 0 && <p className="w-pill">▲ {plural(delta, 'more day')} than {w.year - 1}</p>}
          {w.roll.showUpRun.length >= 7 && (
            <p className="w-sub">Longest unbroken stretch of showing up: <b>{plural(w.roll.showUpRun.length, 'day')}</b> ({shortDate(w.roll.showUpRun.from, w.year)} – {shortDate(w.roll.showUpRun.to, w.year)}).</p>
          )}
        </>
      );
    },
  });

  S.push({
    key: 'checkins', theme: 't-violet',
    render: (a) => (
      <>
        <p className="w-kicker">All together, that's</p>
        <p className="w-huge"><CountUp to={w.overall.checkins} active={a} /></p>
        <p className="w-lead">check-ins</p>
        <p className="w-sub">
          You hit your goal on <b>{fmt(w.overall.done)}</b> of <b>{fmt(w.overall.eligible)}</b> chances
          ({pct(w.overall.rate)}) across days and weeks.
        </p>
        {w.lifetime > w.overall.checkins && (
          <p className="w-pill">{fmt(w.lifetime)} check-ins since you started</p>
        )}
      </>
    ),
  });

  S.push({
    key: 'grid', theme: 't-ink',
    render: () => (
      <>
        <p className="w-kicker">Your year, one square per day</p>
        <div className="w-grid"><YearGrid year={w.year} levels={w.levels} animate /></div>
        {w.roll.perfectDays > 0 && (
          <p className="w-sub">
            <b>{plural(w.roll.perfectDays, 'perfect day')}</b>, when every daily habit got done.
            {w.roll.perfectRun.length >= 2 && <> Best run: <b>{w.roll.perfectRun.length} in a row</b>.</>}
          </p>
        )}
      </>
    ),
  });

  if (w.longestDaily?.longest.length || w.longestWeekly?.longest.length) {
    const h = w.longestDaily?.longest.length ? w.longestDaily : w.longestWeekly;
    const other = h === w.longestDaily && w.longestWeekly?.longest.length >= 3 ? w.longestWeekly : null;
    const ongoing = h.longest.to && h.current > 0 && h.current === h.longest.length;
    S.push({
      key: 'longest', theme: 't-fire',
      render: (a) => (
        <>
          <p className="w-kicker">Your longest streak</p>
          <p className="w-huge">🔥<CountUp to={h.longest.length} active={a} /></p>
          <p className="w-lead">{unitOf(h, h.longest.length)} of {h.name}</p>
          <p className="w-sub">
            {shortDate(h.longest.from, w.year)} – {ongoing ? 'and still going' : shortDate(h.longest.to, w.year)}
          </p>
          {other && (
            <p className="w-pill">Plus {plural(other.longest.length, 'week')} straight of {other.name}</p>
          )}
        </>
      ),
    });
  }

  if (w.mvp) {
    const ranked = [...w.habits].filter(h => h.eligible > 0).sort((a, b) => b.rate - a.rate).slice(0, 6);
    S.push({
      key: 'mvp', theme: 't-green',
      render: () => (
        <>
          <p className="w-kicker">Most consistent habit</p>
          <h2 className="w-title">{w.mvp.name}</h2>
          <p className="w-sub">
            {fmt(w.mvp.done)} of {plural(w.mvp.eligible, w.mvp.weekly ? 'week' : 'day')}: {pct(w.mvp.rate)}.
          </p>
          <HabitBars habits={ranked} />
        </>
      ),
    });
  }

  if (w.comebacks >= 3) {
    S.push({
      key: 'bounce', theme: 't-teal',
      render: (a) => (
        <>
          <p className="w-kicker">Bounce-back rate</p>
          <p className="w-huge"><CountUp to={Math.round(w.bounceRate * 100)} active={a} suffix="%" /></p>
          <p className="w-sub">
            After missing a day, you were back the very next day {pct(w.bounceRate)} of the time.
            You picked a habit back up <b>{plural(w.comebacks, 'time')}</b> this year.
          </p>
          <p className="w-quote">
            One missed day barely matters to habit-building. It's back-to-back misses that hurt.
            <small>— Lally et al., 2009</small>
          </p>
        </>
      ),
    });
  }

  if (w.roll.elapsed >= 21) {
    const best = w.bestWeekday;
    const tracked = w.roll.weekday.filter(v => v > 0);
    const even = Math.max(...tracked) - Math.min(...tracked) < 0.06;
    S.push({
      key: 'rhythm', theme: 't-sun',
      render: () => (
        <>
          <p className="w-kicker">Your rhythm</p>
          <h2 className="w-title">{even ? 'Every day of the week, about the same' : `${WEEKDAYS[best]}s were your day`}</h2>
          {even && <p className="w-sub">No weak days: your best ({WEEKDAYS[best]}) and worst were within a few points. That's consistency.</p>}
          <p className="w-sub">Share of daily habits done, by weekday:</p>
          <Bars values={w.roll.weekday} labels={WEEKDAYS.map(d => d[0])} highlight={best} />
          {w.bestMonth && (
            <>
              <p className="w-sub">And your strongest month was <b>{MONTHS[w.bestMonth.i]}</b>.</p>
              <Bars values={w.roll.month} labels={MONTHS.map(m => m[0])} highlight={w.bestMonth.i} />
            </>
          )}
        </>
      ),
    });
  }

  if (w.time.logged >= 20) {
    const t = w.time;
    S.push({
      key: 'clock', theme: 't-night',
      render: () => (
        <>
          <p className="w-kicker">When you check in</p>
          <h2 className="w-title">Usually around {clock(t.median)}</h2>
          <Bars values={t.hours} labels={t.hours.map((_, h) => (h % 6 === 0 ? hourLabel(h) : ''))}
            highlight={t.peakHour} format={() => hourLabel(t.peakHour)} />
          <p className="w-sub">
            Peak hour: <b>{hourLabel(t.peakHour)}</b>.
            {t.backfilled > 0 && <> You also filled in <b>{plural(t.backfilled, 'day')}</b> after the fact. Keeping the record honest counts too.</>}
          </p>
          <p className="w-fine">Based on {fmt(t.logged)} check-ins logged on the day itself.</p>
        </>
      ),
    });
  }

  if (w.counted.length) {
    S.push({
      key: 'reps', theme: 't-pink',
      render: (a) => (
        <>
          <p className="w-kicker">Counting it up</p>
          {w.counted.slice(0, 3).map((h, i) => (
            <div className="w-rep" key={h.id} style={{ animationDelay: `${i * 150}ms` }}>
              <p className="w-big"><CountUp to={h.reps} active={a} /></p>
              <p className="w-lead">× {h.name}</p>
              <p className="w-sub">
                {h.weekly
                  ? <>Best week: <b>{fmt(h.bestWeek.total)}</b>{h.bestWeek.key && <> (week of {shortDate(h.bestWeek.key, w.year)})</>}. Beat the goal of {h.goal} in {plural(h.overGoal, 'week')}.</>
                  : <>Best day: <b>{fmt(h.best.count)}</b> on {shortDate(h.best.date, w.year)}. Went past your goal of {h.goal} on {plural(h.overGoal, 'day')}.</>}
              </p>
            </div>
          ))}
        </>
      ),
    });
  }

  if (w.improved && w.improved.gain >= 0.05) {
    const im = w.improved;
    S.push({
      key: 'improved', theme: 't-lime',
      render: () => (
        <>
          <p className="w-kicker">Most improved</p>
          <h2 className="w-title">{im.name}</h2>
          <div className="w-vs">
            <div><span>{pct(im.h1)}</span><small>Jan–Jun</small></div>
            <div className="w-arrow">→</div>
            <div className="hi"><span>{pct(im.h2)}</span><small>Jul–Dec</small></div>
          </div>
          <p className="w-sub">Up {Math.round(im.gain * 100)} points in the second half of the year.</p>
        </>
      ),
    });
  }

  if (w.automatic.length) {
    S.push({
      key: 'automatic', theme: 't-violet',
      render: () => (
        <>
          <p className="w-kicker">Past the {AUTOMATIC_DAYS}-day mark</p>
          <h2 className="w-title">{w.automatic.length === 1 ? 'One habit is' : `${w.automatic.length} habits are`} probably on autopilot</h2>
          <ul className="w-list">
            {w.automatic.map(h => <li key={h.id}>{h.name} <span>{plural(h.lifetimeDone, 'day')} done</span></li>)}
          </ul>
          <p className="w-fine">
            In a UCL study, new habits took {AUTOMATIC_DAYS} days on average to feel automatic. Counted from each habit's start, not just this year.
          </p>
        </>
      ),
    });
  }

  if (w.notes.length) {
    const picks = [...new Map([
      w.notes[0], [...w.notes].sort((a, b) => b.note.length - a.note.length)[0], w.notes[w.notes.length - 1],
    ].map(n => [n.date + n.note, n])).values()];
    S.push({
      key: 'notes', theme: 't-paper',
      render: () => (
        <>
          <p className="w-kicker">You wrote {plural(w.notes.length, 'note')}</p>
          {picks.map((n, i) => (
            <blockquote className="w-note" key={i} style={{ animationDelay: `${i * 200}ms` }}>
              “{n.note}”
              <cite>{shortDate(n.date, w.year)} · {n.streak}</cite>
            </blockquote>
          ))}
        </>
      ),
    });
  }

  S.push({
    key: 'persona', theme: 't-holo',
    render: () => (
      <>
        <p className="w-kicker">Your habit personality</p>
        <p className="w-emoji">{w.persona.emoji}</p>
        <h2 className="w-title">{w.persona.name}</h2>
        <p className="w-sub">{w.persona.line}</p>
        {w.persona.traits.length > 0 && (
          <div className="w-traits">
            <p className="w-fine">With a streak of…</p>
            {w.persona.traits.map(t => <span key={t.name}>{t.emoji} {t.name.replace(/^The /, '')}</span>)}
          </div>
        )}
      </>
    ),
  });

  if (w.carrying.length) {
    S.push({
      key: 'carry', theme: 't-fire',
      render: () => (
        <>
          <p className="w-kicker">Carrying into {next}</p>
          <h2 className="w-title">{plural(w.carrying.length, 'streak')} still alive</h2>
          <ul className="w-list">
            {w.carrying.slice(0, 6).map(h => (
              <li key={h.id}>{h.name} <span>🔥 {h.current} {unitOf(h, h.current)}</span></li>
            ))}
          </ul>
          <p className="w-sub">January 1 is a fresh start, and you're not starting from zero.</p>
        </>
      ),
    });
  }

  S.push({
    key: 'summary', theme: 't-intro',
    render: () => (
      <div className="w-card">
        <p className="w-card-head">{w.year} Wrapped{w.partialYear ? '*' : ''}</p>
        <div className="w-card-grid">
          <div><b>{fmt(w.roll.showUpDays)}</b><small>days showed up</small></div>
          <div><b>{fmt(w.overall.checkins)}</b><small>check-ins</small></div>
          {w.longestDaily && <div><b>🔥 {w.longestDaily.longest.length}</b><small>longest streak · {w.longestDaily.name}</small></div>}
          {w.mvp && <div><b>{pct(w.mvp.rate)}</b><small>top habit · {w.mvp.name}</small></div>}
          {w.comebacks >= 3 && <div><b>{pct(w.bounceRate)}</b><small>bounce-back rate</small></div>}
          <div><b>{fmt(w.roll.perfectDays)}</b><small>perfect days</small></div>
          {w.roll.elapsed >= 21 && <div><b>{WEEKDAYS[w.bestWeekday].slice(0, 3)}</b><small>best day</small></div>}
          <div><b>{w.persona.emoji}</b><small>{w.persona.name}</small></div>
        </div>
        {w.partialYear && <p className="w-fine">*through {shortDate(w.yEnd, w.year)}</p>}
        <p className="w-card-foot">See you in {next}. 👋</p>
      </div>
    ),
  });

  S.push({
    key: 'about', theme: 't-ink',
    render: () => (
      <div className="w-about">
        <p className="w-kicker">How these were counted</p>
        <dl>
          <dt>Showed up</dt><dd>A day with at least one check-in on any habit.</dd>
          <dt>Check-ins</dt><dd>Habit-days with any activity. A counted habit's day counts once, however many times you did it.</dd>
          <dt>Goals hit</dt><dd>Days that met a daily habit's goal, plus weeks that met a weekly habit's goal. Today and this week only count once they're done.</dd>
          <dt>Streaks</dt><dd>Same rules as the history view. Runs that began last year count if they reached into this one.</dd>
          <dt>Bounce-back</dt><dd>Of daily-habit misses that ended, the share that lasted exactly one day.</dd>
          <dt>Perfect day</dt><dd>Every daily habit active that day was done.</dd>
          <dt>Check-in time</dt><dd>When a day was last edited, counting only edits made the same day.</dd>
        </dl>
        <button className="w-close-btn" onClick={(e) => { e.stopPropagation(); ctx.onClose(); }}>Done</button>
      </div>
    ),
  });

  return S;
};

// Renders the slide (minus the controls) to a PNG. The image is a static
// snapshot, so the slide's entrance animations are switched off first, for
// good: they've finished by now, and switching them back on would replay them.
const captureSlide = async (root) => {
  root.querySelector('.w-slide')?.classList.add('w-settled');
  return toBlob(root, {
    pixelRatio: 2,
    cacheBust: true,
    style: { position: 'relative', inset: 'auto' },
    filter: (node) => !node.classList?.contains('w-chrome'),
  });
};

const ShareIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3v12" /><path d="M7 8l5-5 5 5" /><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
  </svg>
);

// Sharing an image works best when the PNG is already made: iOS only lets a
// tap open the share sheet if it happens right away, not after a slow render.
// So each slide is captured once its animations settle, and the tap shares that.
function useSlideShare(rootRef, slideId, enabled) {
  const [shot, setShot] = useState(null); // { id, blob }
  const [status, setStatus] = useState('');

  useEffect(() => {
    if (!enabled) return undefined;
    let stale = false; // the user moved on before the capture finished
    const t = setTimeout(async () => {
      if (!rootRef.current) return;
      try {
        const blob = await captureSlide(rootRef.current);
        if (blob && !stale) setShot({ id: slideId, blob });
      } catch (err) {
        console.error('Could not capture slide:', err);
      }
    }, 1900);
    return () => { stale = true; clearTimeout(t); };
  }, [slideId, enabled, rootRef]);

  const share = useCallback(async () => {
    let blob = shot?.id === slideId ? shot.blob : null;
    if (!blob) {
      setStatus('Preparing…');
      try {
        blob = await captureSlide(rootRef.current);
      } catch (err) {
        console.error('Could not capture slide:', err);
      }
      if (!blob) { setStatus('Couldn’t make an image'); return; }
      setShot({ id: slideId, blob });
    }
    setStatus('');
    const file = new File([blob], `wrapped-${slideId}.png`, { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
      } catch (err) {
        // NotAllowedError: the render took too long for the tap to count. It's cached now.
        if (err.name === 'NotAllowedError') setStatus('Ready — tap share again');
        else if (err.name !== 'AbortError') console.error('Share failed:', err);
      }
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, [shot, slideId, rootRef]);

  return { share, status, setStatus };
}

export default function Wrapped({ streaks, userName, onClose }) {
  const years = useMemo(() => wrappedYears(streaks), [streaks]);
  const [pickedYear, setYear] = useState(null);
  const year = pickedYear ?? years[0];
  const [index, setIndex] = useState(0);
  const touch = useRef(null);
  const rootRef = useRef(null);

  const w = useMemo(() => (year ? computeWrapped(streaks, year) : null), [streaks, year]);
  const slides = useMemo(
    () => (w ? buildSlides(w, { years, year, setYear, userName, onClose }) : []),
    [w, years, year, userName, onClose],
  );
  const last = slides.length - 1;
  const go = (d) => setIndex(i => Math.max(0, Math.min(last, i + d)));

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'ArrowRight' || e.key === ' ') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
      else if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  });

  const slide = w ? slides[Math.min(index, last)] : null;
  const slideId = slide ? `${year}-${slide.key}` : '';
  const shareable = !!slide && slide.key !== 'about';
  const { share, status, setStatus } = useSlideShare(rootRef, slideId, shareable);
  useEffect(() => setStatus(''), [slideId, setStatus]);

  if (!w) {
    return (
      <div className="wrapped t-intro">
        <button className="w-x" onClick={onClose} aria-label="Close">×</button>
        <div className="w-slide-inner"><h2 className="w-title">Nothing to wrap yet</h2>
          <p className="w-sub">Track a habit for a few days and come back.</p></div>
      </div>
    );
  }

  const onTap = (e) => {
    if (e.target.closest('button, a, .w-years')) return;
    const x = e.clientX / window.innerWidth;
    go(x < 0.3 ? -1 : 1);
  };
  const onTouchStart = (e) => { touch.current = e.touches[0].clientX; };
  const onTouchEnd = (e) => {
    if (touch.current === null) return;
    const dx = e.changedTouches[0].clientX - touch.current;
    touch.current = null;
    if (Math.abs(dx) > 50) { e.preventDefault(); go(dx < 0 ? 1 : -1); }
  };

  return (
    <div ref={rootRef} className={`wrapped ${slide.theme}`} onClick={onTap} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      <div className="w-progress w-chrome">
        {slides.map((s, i) => <span key={s.key} className={i < index ? 'done' : i === index ? 'now' : ''} />)}
      </div>
      <button className="w-x w-chrome" onClick={onClose} aria-label="Close">×</button>
      {shareable && (
        <button className="w-share w-chrome" onClick={share} aria-label="Share this slide as an image">
          <ShareIcon />
        </button>
      )}
      {status && <p className="w-share-status w-chrome">{status}</p>}
      <div className="w-slide" key={slideId}>
        <div className="w-slide-inner">{slide.render(true)}</div>
        {shareable && slide.key !== 'intro' && (
          <p className="w-stamp">{userName ? `${userName.split(' ')[0]}'s ` : ''}{w.year} Wrapped</p>
        )}
      </div>
    </div>
  );
}
