export interface User {
  id: string;
  email: string;
  name: string;
  role: 'FAN' | 'ADMIN';
  createdAt: string;
}

export interface Match {
  id: string;
  title: string;
  status: 'SCHEDULED' | 'LIVE' | 'INNINGS_BREAK' | 'COMPLETED';
  team1: string;
  team2: string;
  currentInnings: number;
  createdAt: string;
  totalRuns?: number;
  totalWickets?: number;
  overs?: string;
}

export interface Ball {
  id: string;
  matchId: string;
  seq: number;
  innings: number;
  overNumber: number;
  ballInOver: number;
  batsmanName: string;
  bowlerName: string;
  runs: number;
  extras: number;
  extraType?: string | null;
  isWicket: boolean;
  wicketType?: string | null;
  commentary?: string | null;
  totalRuns: number;
  totalWickets: number;
  createdAt: string;
}

export interface Scorecard {
  runs: number;
  wickets: number;
  overs: string;
  runRate: number;
  innings?: number;
  seq?: number;
}

export interface Prediction {
  id: string;
  userId: string;
  matchId: string;
  innings: number;
  over: number;
  bucket: '0-5' | '6-10' | '11+';
  locked: boolean;
  score?: number | null;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  score: number;
  correct: number;
}

export interface ChatMessage {
  id: string;
  userId: string;
  userName: string;
  text: string;
  createdAt: string;
}

export interface InningsSummary {
  id: string;
  matchId: string;
  innings: number;
  summary: string;
  createdAt: string;
}
