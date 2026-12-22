import { useState } from 'react';
import './App.css';
import { demoStreaks } from './utils/demoData';
import { calculateStreak } from './utils/streakUtils';
import StreakList from './components/StreakList';
import CalendarModal from './components/CalendarModal';
import Wrapped from './components/Wrapped';
import YearModal from './components/YearModal';

// Dev only (/?demo): the main screens with made-up data and no sign-in.
// Edits aren't saved anywhere.
const streaks = demoStreaks().map(s => ({ ...s, currentStreak: calculateStreak(s) }));

export default function DemoApp() {
  const [view, setView] = useState(() => (window.location.hash === '#wrapped' ? 'wrapped' : null));
  const [calendar, setCalendar] = useState(null);
  return (
    <div className="app">
      <main className="main">
        <StreakList
          streaks={streaks}
          onOpenCalendar={setCalendar}
          onEditStreak={() => {}}
          onAddStreak={() => {}}
          onOpenWrapped={() => setView('wrapped')}
          onOpenYear={() => setView('year')}
        />
      </main>
      {calendar && <CalendarModal streak={calendar} onClose={() => setCalendar(null)} />}
      {view === 'year' && <YearModal streaks={streaks} onClose={() => setView(null)} />}
      {view === 'wrapped' && <Wrapped streaks={streaks} userName="Demo User" onClose={() => setView(null)} />}
    </div>
  );
}
