'use client';

import { useEffect, useRef, useState } from 'react';
import { ChatMessage, User } from '@/lib/types';
import { ApiError } from '@/lib/api';

interface Props {
  messages: ChatMessage[];
  user: User | null;
  onSend: (text: string) => Promise<void>;
}

export default function ChatPanel({ messages, user, onSend }: Props) {
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    setError('');
    setLoading(true);
    try {
      await onSend(trimmed);
      setText('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to send');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full">
      {/* Message list */}
      <div className="space-y-2 mb-4 max-h-80 overflow-y-auto scrollbar-hide" aria-label="Fan chat" aria-live="polite">
        {messages.length === 0 ? (
          <p className="text-center text-gray-500 text-sm py-8">No messages yet. Say something!</p>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className={`flex gap-2 items-start ${m.userId === user?.id ? 'flex-row-reverse' : ''}`}
            >
              <div
                className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${
                  m.userId === user?.id
                    ? 'bg-green-700 text-white rounded-tr-sm'
                    : 'bg-gray-800 text-gray-200 rounded-tl-sm'
                }`}
              >
                {m.userId !== user?.id && (
                  <p className="text-xs text-gray-400 font-medium mb-0.5">{m.userName}</p>
                )}
                <p>{m.text}</p>
              </div>
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      {user ? (
        <form onSubmit={handleSend} className="flex gap-2" aria-label="Send message">
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Say something…"
            maxLength={500}
            className="flex-1 bg-gray-900 border border-gray-700 rounded-xl px-3 py-2.5 text-sm focus:border-green-500 outline-none"
            aria-label="Message text"
          />
          <button
            type="submit"
            disabled={loading || !text.trim()}
            className="bg-green-600 hover:bg-green-500 disabled:opacity-40 px-4 rounded-xl text-sm font-semibold transition-colors"
            aria-label="Send"
            aria-busy={loading}
          >
            {loading ? '…' : 'Send'}
          </button>
        </form>
      ) : (
        <p className="text-center text-gray-500 text-sm py-3">
          <a href="/auth" className="text-green-400 hover:underline">Sign in</a> to chat
        </p>
      )}

      {error && (
        <p role="alert" className="text-red-400 text-xs mt-2 bg-red-900/30 rounded-lg px-3 py-1.5">
          {error}
        </p>
      )}
    </div>
  );
}
