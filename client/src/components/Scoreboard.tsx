'use client';

import { Match, Scorecard } from '@/lib/types';

const statusColors = {
  LIVE: 'text-green-400',
  SCHEDULED: 'text-gray-400',
  INNINGS_BREAK: 'text-yellow-400',
  COMPLETED: 'text-gray-500',
};

export default function Scoreboard({
  match,
  scorecard,
  connected,
}: {
  match: Match;
  scorecard: Scorecard;
  connected: boolean;
}) {
  return (
    <div
      className="bg-gray-900 border border-gray-800 rounded-2xl p-5 mb-4"
      aria-label="Live scoreboard"
    >
      <div className="flex items-start justify-between mb-3">
        <div>
          <h1 className="text-sm text-gray-400 font-medium leading-tight">{match.title}</h1>
          <div className="flex items-center gap-2 mt-1">
            <span className={`text-xs font-semibold ${statusColors[match.status]}`}>
              {match.status === 'LIVE' ? '● LIVE' : match.status.replace('_', ' ')}
            </span>
            <span
              className={`w-1.5 h-1.5 rounded-full ${connected ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`}
              aria-label={connected ? 'Connected' : 'Reconnecting'}
              title={connected ? 'Real-time connected' : 'Reconnecting…'}
            />
          </div>
        </div>
        <span className="text-xs text-gray-600">Inn. {match.currentInnings}</span>
      </div>

      <div className="flex items-end gap-4">
        <div>
          <p className="text-5xl font-black text-white tabular-nums">
            {scorecard.runs}
            <span className="text-gray-500 text-3xl font-bold">/{scorecard.wickets}</span>
          </p>
          <p className="text-gray-400 text-sm mt-1">{scorecard.overs} overs</p>
        </div>

        <div className="ml-auto text-right">
          <p className="text-2xl font-bold text-green-400 tabular-nums">
            {scorecard.runRate > 0 ? scorecard.runRate.toFixed(2) : '—'}
          </p>
          <p className="text-xs text-gray-500">run rate</p>
        </div>
      </div>
    </div>
  );
}
