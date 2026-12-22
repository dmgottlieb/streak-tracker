import { useState, useEffect } from 'react';
import { subscribeToStreaks } from '../services/streakService';
import { calculateStreak } from '../utils/streakUtils';

// Streaks for the signed-in user. `loading` stays true from sign-in until
// that user's first snapshot arrives, so nothing mistakes "not loaded yet"
// for "no streaks".
export const useStreaks = (userId) => {
  const [data, setData] = useState({ userId: null, streaks: [] });

  useEffect(() => {
    if (!userId) return undefined;
    return subscribeToStreaks(userId, (streaksData) => {
      setData({
        userId,
        streaks: streaksData.map(streak => ({ ...streak, currentStreak: calculateStreak(streak) })),
      });
    });
  }, [userId]);

  const loaded = !!userId && data.userId === userId;
  return { streaks: loaded ? data.streaks : [], loading: !!userId && !loaded };
};
