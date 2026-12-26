'use client';

import { useState, useRef } from 'react';
import { User } from '@/lib/types';
import { ApiError } from '@/lib/api';

interface QA { question: string; answer: string; ts: Date }

interface Props {
  user: User | null;
  onAsk: (question: string) => Promise<string>;
}

const SUGGESTIONS = [
  'Who is the top scorer?',
  'How many sixes have been hit?',
  'What is the current run rate?',
  'Who has the most wickets?',
  'What happened in the last over?',
];

export default function AskPanel({ user, onAsk }: Props) {
  const [question, setQuestion] = useState('');
  const [history, setHistory] = useState<QA[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const handleAsk = async (q: string = question) => {
    const trimmed = q.trim();
    if (!trimmed) return;
    setError('');
    setLoading(true);
    try {
      const answer = await onAsk(trimmed);
      setHistory((prev) => [{ question: trimmed, answer, ts: new Date() }, ...prev]);
      setQuestion('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to get answer');
    } finally {
      setLoading(false);
      inputRef.current?.focus();
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-gray-900 rounded-xl p-4 border border-gray-800">
        <p className="text-sm text-gray-400 mb-1 font-medium">🤖 Ask the match</p>
        <p className="text-xs text-gray-500">
          Ask anything about this match. Answers are grounded in live data only.
        </p>
      </div>

      {/* Suggestions */}
      <div className="flex gap-2 overflow-x-auto scrollbar-hide pb-1">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            onClick={() => handleAsk(s)}
            disabled={loading || !user}
            className="whitespace-nowrap text-xs bg-gray-800 hover:bg-gray-700 border border-gray-700 rounded-full px-3 py-1.5 transition-colors disabled:opacity-40"
          >
            {s}
          </button>
        ))}
      </div>

      {user ? (
        <form
          onSubmit={(e) => { e.preventDefault(); handleAsk(); }}
          className="flex gap-2"
          aria-label="Ask a question"
        >
          <input
            ref={inputRef}
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="e.g. Who is batting?"
            maxLength={500}
            className="flex-1 bg-gray-900 border border-gray-700 rounded-xl px-3 py-2.5 text-sm focus:border-green-500 outline-none"
            aria-label="Your question"
          />
          <button
            type="submit"
            disabled={loading || !question.trim()}
            className="bg-green-600 hover:bg-green-500 disabled:opacity-40 px-4 rounded-xl text-sm font-semibold transition-colors"
            aria-busy={loading}
          >
            {loading ? '…' : 'Ask'}
          </button>
        </form>
      ) : (
        <p className="text-center text-gray-500 text-sm py-2">
          <a href="/auth" className="text-green-400 hover:underline">Sign in</a> to ask questions
        </p>
      )}

      {error && (
        <p role="alert" className="text-red-400 text-sm bg-red-900/30 rounded-lg px-3 py-2">{error}</p>
      )}

      {/* Q&A history */}
      <div className="space-y-3" aria-label="Q&A history" aria-live="polite">
        {loading && (
          <div className="bg-gray-900 rounded-xl p-4 border border-gray-800 animate-pulse">
            <p className="h-3 bg-gray-700 rounded w-2/3 mb-2" />
            <p className="h-3 bg-gray-800 rounded w-full" />
          </div>
        )}
        {history.map((qa, i) => (
          <div key={i} className="bg-gray-900 rounded-xl p-4 border border-gray-800 space-y-2">
            <p className="text-sm font-medium text-gray-300">❓ {qa.question}</p>
            <p className="text-sm text-gray-200 leading-relaxed">🤖 {qa.answer}</p>
            <p className="text-xs text-gray-600">{qa.ts.toLocaleTimeString()}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
