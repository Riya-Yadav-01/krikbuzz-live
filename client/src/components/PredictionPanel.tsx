'use client';

import { useState } from 'react';
import { Ball, Match } from '@/lib/types';
import { User } from '@/lib/types';
import { ApiError } from '@/lib/api';

interface Props {
  matchId: string;
  match: Match;
  balls: Ball[];
  token: string | null;
  user: User | null;
  onSubmit: (over: number, bucket: string) => Promise<void>;
}

const BUCKETS = ['0-5', '6-10', '11+'] as const;

function getCurrentOver(balls: Ball[]): number {
  if (balls.length === 0) return 1;
  const last = balls[balls.length - 1];
  // If we're in the middle of an over, next prediction is for this over + 1
  return last.ballInOver === 6 ? last.overNumber + 1 : last.overNumber + 1;
}

export default function PredictionPanel({ match, balls, token, user, onSubmit }: Props) {
  const [selected, setSelected] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const nextOver = getCurrentOver(balls);

  if (!user || !token) {
    return (
      <div className="text-center py-10 text-gray-500">
        <p className="text-2xl mb-2">🔮</p>
        <p>Sign in to make predictions</p>
      </div>
    );
  }

  if (match.status === 'COMPLETED') {
    return (
      <div className="text-center py-10 text-gray-500">
        <p>Match is over. Check the leaderboard!</p>
      </div>
    );
  }

  const handleSubmit = async () => {
    if (!selected) return;
    setError('');
    setSuccess('');
    setLoading(true);
    try {
      await onSubmit(nextOver, selected);
      setSuccess(`✓ Prediction for Over ${nextOver} locked in!`);
      setSelected('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to submit');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-gray-900 rounded-xl p-4 border border-gray-800">
        <h2 className="font-semibold text-sm text-gray-300 mb-1">
          Predict runs in <span className="text-green-400">Over {nextOver}</span>
        </h2>
        <p className="text-xs text-gray-500">
          Predict before the over starts. Lock in your answer to score points!
        </p>
      </div>

      <div className="grid grid-cols-3 gap-3" role="radiogroup" aria-label="Run bucket">
        {BUCKETS.map((bucket) => (
          <button
            key={bucket}
            role="radio"
            aria-checked={selected === bucket}
            onClick={() => setSelected(bucket)}
            className={`py-4 rounded-xl border-2 font-bold text-lg transition-all ${
              selected === bucket
                ? 'border-green-500 bg-green-500/20 text-green-300'
                : 'border-gray-700 bg-gray-900 text-gray-300 hover:border-gray-500'
            }`}
          >
            {bucket}
          </button>
        ))}
      </div>

      <div className="bg-gray-900 rounded-xl p-3 border border-gray-800 text-xs text-gray-500 space-y-1">
        <p>🎯 Exact bucket: <span className="text-white font-semibold">10 pts</span></p>
        <p>📍 Adjacent bucket: <span className="text-white font-semibold">3 pts</span></p>
        <p>❌ Miss: <span className="text-white font-semibold">0 pts</span></p>
      </div>

      {error && <p role="alert" className="text-red-400 text-sm bg-red-900/30 rounded-lg px-3 py-2">{error}</p>}
      {success && <p role="status" className="text-green-400 text-sm bg-green-900/30 rounded-lg px-3 py-2">{success}</p>}

      <button
        onClick={handleSubmit}
        disabled={!selected || loading}
        className="w-full bg-green-600 hover:bg-green-500 disabled:opacity-40 disabled:cursor-not-allowed rounded-xl py-3 font-semibold transition-colors"
        aria-busy={loading}
      >
        {loading ? 'Submitting…' : `Predict Over ${nextOver}`}
      </button>
    </div>
  );
}
