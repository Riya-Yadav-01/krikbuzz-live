'use client';

import { LeaderboardEntry } from '@/lib/types';

const medals = ['🥇', '🥈', '🥉'];

export default function LeaderboardPanel({
  leaderboard,
  currentUserId,
}: {
  leaderboard: LeaderboardEntry[];
  currentUserId?: string;
}) {
  if (leaderboard.length === 0) {
    return (
      <div className="text-center py-12 text-gray-500">
        <p className="text-3xl mb-2">🏆</p>
        <p>No scores yet.</p>
        <p className="text-xs mt-1">Make predictions to appear here!</p>
      </div>
    );
  }

  return (
    <div>
      <h2 className="font-semibold text-sm text-gray-400 mb-3">Top predictors this match</h2>
      <ul className="space-y-2" aria-label="Leaderboard">
        {leaderboard.map((entry) => (
          <li
            key={entry.userId}
            className={`flex items-center gap-3 rounded-xl p-3 border ${
              entry.userId === currentUserId
                ? 'bg-green-900/20 border-green-800/40'
                : 'bg-gray-900 border-gray-800'
            }`}
            aria-current={entry.userId === currentUserId ? 'true' : undefined}
          >
            <span className="text-lg w-6 text-center flex-shrink-0">
              {entry.rank <= 3 ? medals[entry.rank - 1] : entry.rank}
            </span>
            <div className="flex-1 min-w-0">
              <p className="font-medium text-sm truncate">
                {entry.name}
                {entry.userId === currentUserId && (
                  <span className="text-green-400 text-xs ml-1">(you)</span>
                )}
              </p>
              <p className="text-xs text-gray-500">{entry.correct} exact predictions</p>
            </div>
            <span className="font-bold text-lg text-green-400 tabular-nums">{entry.score}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
