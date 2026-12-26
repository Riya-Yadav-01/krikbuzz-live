import { Match } from '@/lib/types';

const statusColors = {
  LIVE: 'bg-green-500/20 text-green-400',
  SCHEDULED: 'bg-gray-700/40 text-gray-400',
  INNINGS_BREAK: 'bg-yellow-500/20 text-yellow-400',
  COMPLETED: 'bg-gray-700/40 text-gray-500',
};

export default function MatchCard({ match }: { match: Match }) {
  return (
    <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 hover:border-green-800/50 transition-colors">
      <div className="flex items-start justify-between gap-2 mb-2">
        <h2 className="font-semibold text-sm leading-snug">{match.title}</h2>
        <span className={`text-xs px-2 py-0.5 rounded-full whitespace-nowrap flex-shrink-0 font-medium ${statusColors[match.status]}`}>
          {match.status === 'LIVE' ? '● LIVE' : match.status.replace('_', ' ')}
        </span>
      </div>

      {(match.totalRuns !== undefined) && (
        <div className="mt-2">
          <p className="text-2xl font-bold text-green-400">
            {match.totalRuns}<span className="text-gray-500 text-lg">/{match.totalWickets}</span>
          </p>
          <p className="text-xs text-gray-500 mt-0.5">{match.overs} overs</p>
        </div>
      )}
    </div>
  );
}
