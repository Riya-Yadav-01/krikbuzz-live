'use client';

import { useEffect, useRef } from 'react';
import { Ball } from '@/lib/types';

function BallBadge({ ball }: { ball: Ball }) {
  if (ball.isWicket) {
    return (
      <span className="w-8 h-8 rounded-full bg-red-600 flex items-center justify-center text-xs font-black text-white flex-shrink-0">
        W
      </span>
    );
  }
  if (ball.extraType) {
    return (
      <span className="w-8 h-8 rounded-full bg-gray-700 border border-gray-600 flex items-center justify-center text-xs font-bold text-gray-300 flex-shrink-0">
        {ball.extraType === 'wide' ? 'Wd' : 'Nb'}
      </span>
    );
  }
  if (ball.runs === 6) {
    return (
      <span className="w-8 h-8 rounded-full bg-purple-600 flex items-center justify-center text-sm font-black text-white flex-shrink-0">
        6
      </span>
    );
  }
  if (ball.runs === 4) {
    return (
      <span className="w-8 h-8 rounded-full bg-blue-600 flex items-center justify-center text-sm font-black text-white flex-shrink-0">
        4
      </span>
    );
  }
  return (
    <span className="w-8 h-8 rounded-full bg-gray-800 border border-gray-700 flex items-center justify-center text-sm font-bold text-gray-200 flex-shrink-0">
      {ball.runs}
    </span>
  );
}

export default function BallFeed({ balls }: { balls: Ball[] }) {
  const bottomRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to latest ball
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [balls.length]);

  if (balls.length === 0) {
    return (
      <div className="text-center py-12 text-gray-500">
        <p className="text-3xl mb-2">🏏</p>
        <p>Waiting for the first ball…</p>
      </div>
    );
  }

  // Show newest first
  const reversedBalls = [...balls].reverse();

  return (
    <div aria-label="Ball-by-ball feed" aria-live="polite">
      <ul className="space-y-2">
        {reversedBalls.map((ball, i) => (
          <li
            key={ball.seq}
            className={`flex items-start gap-3 bg-gray-900 rounded-xl p-3 ${i === 0 ? 'ball-enter border border-green-900/40' : 'border border-transparent'}`}
          >
            <BallBadge ball={ball} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-gray-500">
                  Over {ball.overNumber}.{ball.ballInOver}
                </span>
                <span className="text-xs font-mono text-gray-500">
                  {ball.totalRuns}/{ball.totalWickets}
                </span>
              </div>
              <p className="text-sm text-gray-200 mt-0.5">
                <span className="font-medium">{ball.batsmanName}</span>
                <span className="text-gray-500"> vs </span>
                <span className="font-medium">{ball.bowlerName}</span>
              </p>
              {ball.isWicket && (
                <p className="text-xs text-red-400 font-semibold mt-0.5">
                  OUT – {ball.wicketType}
                </p>
              )}
              {ball.commentary && (
                <p className="text-xs text-gray-400 mt-1 italic leading-relaxed">
                  &ldquo;{ball.commentary}&rdquo;
                </p>
              )}
            </div>
          </li>
        ))}
      </ul>
      <div ref={bottomRef} />
    </div>
  );
}
