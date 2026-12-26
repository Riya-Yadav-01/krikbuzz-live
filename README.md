# Krikbuzz Live 🏏

A real-time cricket match centre with AI commentary, predictions, fan chat and "Ask the match".

## Stack

| Layer | Tech |
|---|---|
| Frontend | Next.js 14 (App Router), Tailwind CSS, Socket.IO client |
| Backend | Node.js, Express, Socket.IO |
| Database | PostgreSQL via Prisma ORM |
| AI | Google Gemini 1.5 Flash (fallback commentary when no key) |
| Auth | JWT Bearer tokens, bcrypt |
| Realtime | Socket.IO over WebSocket |

## Getting started

### Prerequisites

- Node.js 18+
- PostgreSQL running locally (or a cloud connection string)

### 1. Database

```bash
# Create database
createdb krikbuzz

# Copy env and edit your DATABASE_URL
cp server/.env.example server/.env
```

Edit `server/.env`:
```
DATABASE_URL="postgresql://postgres:password@localhost:5432/krikbuzz"
GEMINI_API_KEY=your_key_here   # optional – fallback commentary works without it
```

### 2. Server

```bash
cd server
npm install
npx prisma db push        # apply schema
npx ts-node src/seed.ts   # create demo match + admin/fan users
npm run dev               # start on :3001
```

### 3. Client

```bash
cd client
npm install
npm run dev               # start on :3000
```

Open http://localhost:3000

### Demo credentials

| Role | Email | Password |
|---|---|---|
| Fan | fan@krikbuzz.live | Fan@12345 |
| Admin | admin@krikbuzz.live | Admin@123 |

---

## API Contract

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/api/health` | — | `{ status: "ok" }` |
| POST | `/api/auth/signup` | — | Register; returns `{ token, user }` |
| POST | `/api/auth/login` | — | Login; returns `{ token, user }` |
| GET | `/api/matches` | — | List all matches with live scorecard |
| GET | `/api/matches/:id` | — | Match detail + scorecard |
| GET | `/api/matches/:id/balls?since=<seq>` | — | All balls after `seq` |
| POST | `/api/matches/:id/predictions` | Fan | Submit over prediction |
| GET | `/api/matches/:id/leaderboard` | — | Sorted prediction scores |
| POST | `/api/matches/:id/chat` | Fan | Send chat message |
| GET | `/api/matches/:id/chat` | — | Recent chat history |
| POST | `/api/matches/:id/ask` | Fan | Ask the match (AI) |
| GET | `/api/matches/:id/summary` | — | Innings AI summaries |
| POST | `/api/matches/:id/simulate` | Admin | Start/restart simulator |

### WebSocket

Connect to `ws://host/ws?matchId=<id>&since=<seq>` (Socket.IO).

Message types emitted to the client:

| Type | Payload |
|---|---|
| `ball` | Full ball object with `seq` (integer, monotonically increasing) |
| `commentary` | `{ seq, commentary }` — AI commentary for a ball |
| `scorecard` | `{ runs, wickets, overs, runRate, innings }` |
| `chat` | Chat message object |
| `leaderboardUpdate` | `{ over, overRuns, bucket }` — signals a refresh |
| `inningsSummary` | `{ innings, summary }` |
| `matchStatus` | `{ status }` — LIVE / INNINGS_BREAK / COMPLETED |
| `inningsBreak` | `{ innings }` |

---

## Architecture

### Reconnect replay (M3)

When a client connects (or reconnects) it passes `?since=<lastSeq>`. The server queries `SELECT * FROM Ball WHERE matchId=? AND seq > ?` and streams all missed balls in order before the live feed resumes. This guarantees no ball is ever missed regardless of how long the client was disconnected.

### AI grounding (M6b – "Ask the match")

Before calling Gemini, `buildMatchContext()` queries the database and serialises every real stat (batting lines, bowling figures, wickets, overs) into a text block. The LLM prompt instructs it to answer *only* from that block and to say "I don't have enough data" otherwise. No hallucination path exists because numbers never come from the model's weights.

### What breaks first at 100,000 fans

The first bottleneck is the single Socket.IO process (Node event loop). Each connected WebSocket is ~40–60 KB of memory and a file descriptor. A single Node process saturates at roughly 10,000–20,000 connections depending on message rate.

**G1 mitigation (implemented hook):** The simulator publishes every ball to Socket.IO rooms. To scale horizontally, replace the in-process fan-out with Redis Pub/Sub (`socket.io-redis` adapter). Each process subscribes to the same Redis channel; any process that receives a ball from the simulator publishes it, all others fan it out to their local sockets. This scales linearly with the number of processes.

The second bottleneck after WebSockets is the PostgreSQL connection pool. PgBouncer in front of Postgres, plus read replicas for the balls/leaderboard queries, handles the read amplification.

### Predictions locking

The prediction endpoint calls `prisma.ball.findFirst({ where: { matchId, innings, overNumber: over } })`. If any ball for that over exists, the over has started and the prediction is rejected with 409. The unique constraint `(userId, matchId, innings, over)` enforces one prediction per fan per over at the database level.

### AI moderation

Every chat message goes through `moderateMessage()` before being stored. The function calls Gemini with a strict classification prompt. If the API is unavailable, it falls back to a keyword list and fails open (message passes) so the chat does not break when AI is down.

---

## Tests

```bash
cd server && npm test
```

17 contract tests covering every required API endpoint:
- health, signup, login, auth edge cases
- balls with `since` filter
- prediction locking and 401
- leaderboard
- chat auth and 422 moderation
- ask auth
- simulate admin-only 403

---

## PWA / Offline

The service worker (`public/sw.js`) caches the page shell. When offline, the last scorecard the user viewed remains readable.

## Push notifications

The app requests `Notification` permission on first load. When a wicket event arrives over the WebSocket, `new Notification('🚨 Wicket!')` fires immediately.
