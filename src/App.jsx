import { useState } from 'react';
import './App.css';
import { useAuth } from './hooks/useAuth';
import { useStreaks } from './hooks/useStreaks';
import Header from './components/Header';
import StreakList from './components/StreakList';
import AddStreakModal from './components/AddStreakModal';
import CalendarModal from './components/CalendarModal';
import Wrapped from './components/Wrapped';
import YearModal from './components/YearModal';

function App() {
  const { user, loading: authLoading, signInWithGoogle, signOut, error, isConfigured } = useAuth();
  const { streaks, loading: streaksLoading } = useStreaks(user?.uid);
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedStreak, setSelectedStreak] = useState(null);
  const [editingStreak, setEditingStreak] = useState(null);
  // #wrapped in the URL opens the year in review directly.
  const [showYear, setShowYear] = useState(false);
  const [showWrapped, setShowWrapped] = useState(() => window.location.hash === '#wrapped');

  const closeWrapped = () => {
    setShowWrapped(false);
    if (window.location.hash === '#wrapped') {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  };

  if (authLoading) {
    return (
      <div className="app">
        <div className="loading">Loading...</div>
      </div>
    );
  }

  if (!isConfigured) {
    return (
      <div className="app">
        <Header user={null} onSignIn={signInWithGoogle} />
        <div className="welcome">
          <h2>Firebase Not Configured</h2>
          <p style={{ color: '#DC2626' }}>
            Firebase configuration is missing. Please set up your Firebase project and add credentials to .env file.
          </p>
          <p>See README.md for setup instructions.</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="app">
        <Header user={null} onSignIn={signInWithGoogle} />
        <div className="welcome">
          <h2>Welcome to Streak Tracker</h2>
          <p>Track your daily habits and build lasting streaks.</p>
          <p>Sign in with Google to get started.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="app">
      <Header
        user={user}
        onSignIn={signInWithGoogle}
        onSignOut={signOut}
        streaks={streaks}
      />
      <main className="main">
        {streaksLoading ? (
          <div className="loading">Loading your streaks...</div>
        ) : (
          <StreakList
            streaks={streaks}
            onOpenCalendar={setSelectedStreak}
            onEditStreak={setEditingStreak}
            onAddStreak={() => setShowAddModal(true)}
            onOpenWrapped={() => setShowWrapped(true)}
            onOpenYear={() => setShowYear(true)}
          />
        )}
      </main>

      {showAddModal && (
        <AddStreakModal
          userId={user.uid}
          onClose={() => setShowAddModal(false)}
        />
      )}

      {editingStreak && (
        <AddStreakModal
          userId={user.uid}
          streak={editingStreak}
          onClose={() => setEditingStreak(null)}
        />
      )}

      {showYear && (
        <YearModal streaks={streaks} onClose={() => setShowYear(false)} />
      )}

      {showWrapped && !streaksLoading && (
        <Wrapped streaks={streaks} userName={user.displayName} onClose={closeWrapped} />
      )}

      {selectedStreak && (
        <CalendarModal
          streak={selectedStreak}
          onClose={() => setSelectedStreak(null)}
        />
      )}
    </div>
  );
}

export default App;
