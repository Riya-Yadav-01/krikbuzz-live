'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import type { Socket } from 'socket.io-client';
import { Ball, ChatMessage, LeaderboardEntry, Match, Scorecard, InningsSummary } from '@/lib/types';
import { getSocket, disconnectSocket } from '@/lib/socket';
import { useAuth } from '@/contexts/AuthContext';
import { submitPrediction, sendChat, askMatch, getLeaderboard } from '@/lib/api';
import { ApiError } from '@/lib/api';
import Scoreboard from './Scoreboard';
import BallFeed from './BallFeed';
import PredictionPanel from './PredictionPanel';
import LeaderboardPanel from './LeaderboardPanel';
import ChatPanel from './ChatPanel';
import AskPanel from './AskPanel';

type Tab = 'feed' | 'predict' | 'leaderboard' | 'chat' | 'ask';

interface Props {
  matchId: string;
  initialMatch: Match;
  initialScorecard: Scorecard;
  initialBalls: Ball[];
  initialChat: ChatMessage[];
  initialLeaderboard: LeaderboardEntry[];
  initialSummaries: InningsSummary[];
}

export default function MatchClient({ matchId, initialMatch, initialScorecard, initialBalls, initialChat, initialLeaderboard, initialSummaries }: Props) {
  const { user, token } = useAuth();
  const [match, setMatch] = useState<Match>(initialMatch);
  const [scorecard, setScorecard] = useState<Scorecard>(initialScorecard);
  const [balls, setBalls] = useState<Ball[]>(initialBalls);
  const [chat, setChat] = useState<ChatMessage[]>(initialChat);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>(initialLeaderboard);
  const [summaries, setSummaries] = useState<InningsSummary[]>(initialSummaries);
  const [tab, setTab] = useState<Tab>('feed');
  const [connected, setConnected] = useState(false);
  const [notification, setNotification] = useState<string | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const lastSeqRef = useRef<number>(initialBalls.length > 0 ? initialBalls[initialBalls.length - 1].seq : -1);

  const notify = useCallback((msg: string) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 4000);
  }, []);

  useEffect(() => {
    const sock = getSocket(matchId, lastSeqRef.current, token || undefined);
    socketRef.current = sock;
    sock.on('connect', () => setConnected(true));
    sock.on('disconnect', () => setConnected(false));
    sock.on('ball', (ball: Ball) => {
      setBalls((prev) => {
        if (prev.some((b) => b.seq === ball.seq)) return prev;
        lastSeqRef.current = Math.max(lastSeqRef.current, ball.seq);
        return [...prev, ball];
      });
      if (ball.isWicket) {
        notify(`🚨 WICKET! ${ball.batsmanName} is out!`);
        if ('Notification' in window && Notification.permission === 'granted') {
          new Notification('🚨 Wicket!', { body: `${ball.batsmanName} dismissed by ${ball.bowlerName}` });
        }
      }
    });
    sock.on('commentary', ({ seq, commentary }: { seq: number; commentary: string }) => {
      setBalls((prev) => prev.map((b) => (b.seq === seq ? { ...b, commentary } : b)));
    });
    sock.on('scorecard', (sc: Scorecard & { status?: string }) => {
      setScorecard({ runs: sc.runs, wickets: sc.wickets, overs: sc.overs || scorecard.overs, runRate: sc.runRate || scorecard.runRate });
      if (sc.status) setMatch((m) => ({ ...m, status: sc.status as Match['status'] }));
    });
    sock.on('chat', (msg: ChatMessage) => {
      setChat((prev) => { if (prev.some((m) => m.id === msg.id)) return prev; return [...prev, msg]; });
    });
    sock.on('leaderboardUpdate', async () => {
      try { const { leaderboard: lb } = await getLeaderboard(matchId); setLeaderboard(lb); } catch {}
    });
    sock.on('inningsSummary', (payload: InningsSummary) => {
      setSummaries((prev) => [...prev.filter((s) => s.innings !== payload.innings), payload].sort((a, b) => a.innings - b.innings));
      notify(`📋 Innings ${payload.innings} summary available!`);
    });
    sock.on('matchStatus', ({ status }: { status: string }) => {
      setMatch((m) => ({ ...m, status: status as Match['status'] }));
      if (status === 'INNINGS_BREAK') notify('⏸ Innings break');
      if (status === 'COMPLETED') notify('🏆 Match completed!');
    });
    return () => { disconnectSocket(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchId]);

  useEffect(() => {
    if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission();
  }, []);

  const tabs: { id: Tab; label: string }[] = [
    { id: 'feed', label: '🎯 Live' },
    { id: 'predict', label: '🔮 Predict' },
    { id: 'leaderboard', label: '🏆 Board' },
    { id: 'chat', label: '💬 Chat' },
    { id: 'ask', label: '🤖 Ask' },
  ];

  return (
    <div>
      {notification && (
        <div role="status" aria-live="polite" className="fixed top-16 left-1/2 -translate-x-1/2 z-50 bg-green-700 text-white text-sm px-4 py-2 rounded-full shadow-lg">
          {notification}
        </div>
      )}
      <Scoreboard match={match} scorecard={scorecard} connected={connected} />
      {summaries.length > 0 && (
        <div className="mb-4 space-y-2">
          {summaries.map((s) => (
            <div key={s.innings} className="bg-blue-900/30 border border-blue-800/40 rounded-xl p-3 text-sm text-blue-200">
              <p className="font-semibold text-blue-400 mb-1">📋 Innings {s.innings} Summary</p>
              <p>{s.summary}</p>
            </div>
          ))}
        </div>
      )}
      <div className="flex gap-1 bg-gray-900 rounded-xl p-1 mb-4 overflow-x-auto scrollbar-hide" role="tablist">
        {tabs.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
            className={`flex-1 min-w-max px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${tab === t.id ? 'bg-green-700 text-white' : 'text-gray-400 hover:text-white hover:bg-gray-800'}`}>
            {t.label}
          </button>
        ))}
      </div>
      <div hidden={tab !== 'feed'}><BallFeed balls={balls} /></div>
      <div hidden={tab !== 'predict'}>
        <PredictionPanel matchId={matchId} match={match} balls={balls} token={token} user={user}
          onSubmit={async (over, bucket) => { if (!token) return; await submitPrediction(matchId, { innings: match.currentInnings, over, bucket }, token); }} />
      </div>
      <div hidden={tab !== 'leaderboard'}><LeaderboardPanel leaderboard={leaderboard} currentUserId={user?.id} /></div>
      <div hidden={tab !== 'chat'}>
        <ChatPanel messages={chat} user={user} onSend={async (text) => {
          if (!token) throw new Error('Sign in to chat');
          const { message } = await sendChat(matchId, text, token);
          setChat((prev) => { if (prev.some((m) => m.id === message.id)) return prev; return [...prev, message]; });
        }} />
      </div>
      <div hidden={tab !== 'ask'}>
        <AskPanel user={user} onAsk={async (question) => {
          if (!token) throw new ApiError(401, 'Sign in to ask questions');
          const { answer } = await askMatch(matchId, question, token);
          return answer;
        }} />
      </div>
    </div>
  );
}
