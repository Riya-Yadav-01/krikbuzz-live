const BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(path: string, options: RequestInit = {}, token?: string): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${BASE}${path}`, { ...options, headers });
  const json = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new ApiError(res.status, json.error || `HTTP ${res.status}`);
  }
  return json as T;
}

// Auth
export const signup = (data: { email: string; password: string; name: string }) =>
  request<{ token: string; user: import('./types').User }>('/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify(data),
  });

export const login = (data: { email: string; password: string }) =>
  request<{ token: string; user: import('./types').User }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(data),
  });

// Matches
export const getMatches = () =>
  request<{ matches: import('./types').Match[] }>('/api/matches');

export const getMatch = (id: string) =>
  request<{ match: import('./types').Match; scorecard: import('./types').Scorecard }>(`/api/matches/${id}`);

export const getBalls = (id: string, since = -1) =>
  request<{ balls: import('./types').Ball[] }>(`/api/matches/${id}/balls?since=${since}`);

// Predictions
export const submitPrediction = (
  matchId: string,
  data: { innings: number; over: number; bucket: string },
  token: string
) =>
  request<{ prediction: import('./types').Prediction }>(`/api/matches/${matchId}/predictions`, {
    method: 'POST',
    body: JSON.stringify(data),
  }, token);

// Leaderboard
export const getLeaderboard = (matchId: string) =>
  request<{ leaderboard: import('./types').LeaderboardEntry[] }>(`/api/matches/${matchId}/leaderboard`);

// Chat
export const getChatHistory = (matchId: string) =>
  request<{ messages: import('./types').ChatMessage[] }>(`/api/matches/${matchId}/chat`);

export const sendChat = (matchId: string, text: string, token: string) =>
  request<{ message: import('./types').ChatMessage }>(`/api/matches/${matchId}/chat`, {
    method: 'POST',
    body: JSON.stringify({ text }),
  }, token);

// Ask the match
export const askMatch = (matchId: string, question: string, token: string) =>
  request<{ answer: string }>(`/api/matches/${matchId}/ask`, {
    method: 'POST',
    body: JSON.stringify({ question }),
  }, token);

// Summary
export const getInningsSummary = (matchId: string) =>
  request<{ summaries: import('./types').InningsSummary[] }>(`/api/matches/${matchId}/summary`);
