import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth, requireAdmin } from '../middleware/auth';
import { moderateMessage, askMatchQuestion } from '../lib/gemini';
import { buildMatchContext } from '../lib/matchContext';
import { startMatchSimulation } from '../simulator';
import type { Server as IOServer } from 'socket.io';

const router = Router();

/** Express params can be string | string[] – we always use string IDs */
const pid = (p: string | string[]): string => (Array.isArray(p) ? p[0] : p);

// ─── Rate limit store for chat (in-memory per process) ───────────────────────
const chatRateMap = new Map<string, number[]>(); // userId -> timestamps

function checkChatRateLimit(userId: string): boolean {
  const now = Date.now();
  const windowMs = 10_000;
  const limit = 5;
  const timestamps = (chatRateMap.get(userId) || []).filter((t) => now - t < windowMs);
  if (timestamps.length >= limit) return false;
  timestamps.push(now);
  chatRateMap.set(userId, timestamps);
  return true;
}

// ─── GET /api/matches ─────────────────────────────────────────────────────────
router.get('/', async (_req: Request, res: Response): Promise<void> => {
  const matches = await prisma.match.findMany({
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      title: true,
      status: true,
      team1: true,
      team2: true,
      currentInnings: true,
      createdAt: true,
      _count: { select: { balls: true } },
    },
  });

  const enriched = await Promise.all(
    matches.map(async (m) => {
      const lastBall = await prisma.ball.findFirst({
        where: { matchId: m.id },
        orderBy: { seq: 'desc' },
      });
      return {
        ...m,
        totalRuns: lastBall?.totalRuns ?? 0,
        totalWickets: lastBall?.totalWickets ?? 0,
        overs: lastBall ? `${lastBall.overNumber - 1}.${lastBall.ballInOver}` : '0.0',
      };
    })
  );

  res.json({ matches: enriched });
});

// ─── GET /api/matches/:id ─────────────────────────────────────────────────────
router.get('/:id', async (req: Request, res: Response): Promise<void> => {
  const matchId = pid(req.params.id);
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) { res.status(404).json({ error: 'Match not found' }); return; }

  const lastBall = await prisma.ball.findFirst({
    where: { matchId: match.id },
    orderBy: { seq: 'desc' },
  });

  const legalBalls = await prisma.ball.count({
    where: { matchId: match.id, extraType: null },
  });
  const runRate = legalBalls > 0 ? (lastBall?.totalRuns ?? 0) / (legalBalls / 6) : 0;

  res.json({
    match,
    scorecard: {
      runs: lastBall?.totalRuns ?? 0,
      wickets: lastBall?.totalWickets ?? 0,
      overs: `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`,
      runRate: parseFloat(runRate.toFixed(2)),
    },
  });
});

// ─── GET /api/matches/:id/balls?since=<seq> ───────────────────────────────────
router.get('/:id/balls', async (req: Request, res: Response): Promise<void> => {
  const matchId = pid(req.params.id);
  const since = parseInt(String(req.query.since ?? '-1'), 10);

  const balls = await prisma.ball.findMany({
    where: { matchId, seq: { gt: since } },
    orderBy: { seq: 'asc' },
    take: 300,
  });

  res.json({ balls });
});

// ─── POST /api/matches/:id/predictions ───────────────────────────────────────
const PredictionSchema = z.object({
  innings: z.number().int().min(1).max(2),
  over: z.number().int().min(1),
  bucket: z.enum(['0-5', '6-10', '11+']),
});

router.post('/:id/predictions', requireAuth, async (req: Request, res: Response): Promise<void> => {
  const parsed = PredictionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.errors[0].message });
    return;
  }
  const { innings, over, bucket } = parsed.data;
  const userId = req.user!.userId;
  const matchId = pid(req.params.id);

  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) { res.status(404).json({ error: 'Match not found' }); return; }

  // Predictions lock once the over starts
  const overStarted = await prisma.ball.findFirst({
    where: { matchId, innings, overNumber: over },
  });
  if (overStarted) {
    res.status(409).json({ error: 'This over has already started. Predictions are locked.' });
    return;
  }

  try {
    const prediction = await prisma.prediction.upsert({
      where: { userId_matchId_innings_over: { userId, matchId, innings, over } },
      create: { userId, matchId, innings, over, bucket, locked: false },
      update: { bucket },
    });
    res.status(201).json({ prediction });
  } catch {
    res.status(409).json({ error: 'Prediction already submitted for this over' });
  }
});

// ─── GET /api/matches/:id/leaderboard ────────────────────────────────────────
router.get('/:id/leaderboard', async (req: Request, res: Response): Promise<void> => {
  const matchId = pid(req.params.id);

  const predictions = await prisma.prediction.findMany({
    where: { matchId, score: { not: null } },
    include: { user: { select: { id: true, name: true } } },
  });

  const scoreMap: Record<string, { userId: string; name: string; score: number; correct: number }> = {};
  for (const p of predictions) {
    if (!scoreMap[p.userId]) {
      scoreMap[p.userId] = { userId: p.userId, name: p.user.name, score: 0, correct: 0 };
    }
    scoreMap[p.userId].score += p.score ?? 0;
    if (p.score === 10) scoreMap[p.userId].correct += 1;
  }

  const leaderboard = Object.values(scoreMap)
    .sort((a, b) => b.score - a.score)
    .map((entry, i) => ({ rank: i + 1, ...entry }));

  res.json({ leaderboard });
});

// ─── POST /api/matches/:id/chat ───────────────────────────────────────────────
const ChatSchema = z.object({ text: z.string().min(1).max(500) });

router.post('/:id/chat', requireAuth, async (req: Request, res: Response): Promise<void> => {
  const parsed = ChatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.errors[0].message });
    return;
  }
  const { text } = parsed.data;
  const userId = req.user!.userId;
  const matchId = pid(req.params.id);

  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) { res.status(404).json({ error: 'Match not found' }); return; }

  if (!checkChatRateLimit(userId)) {
    res.status(429).json({ error: 'Too many messages. Slow down.' });
    return;
  }

  const modResult = await moderateMessage(text);
  if (modResult.blocked) {
    res.status(422).json({ error: `Message blocked: ${modResult.reason}` });
    return;
  }

  const user = await prisma.user.findUnique({ where: { id: userId }, select: { name: true } });

  const message = await prisma.chatMessage.create({
    data: { matchId, userId, text },
  });

  const payload = {
    type: 'chat',
    id: message.id,
    matchId,
    userId,
    userName: user?.name || 'Fan',
    text,
    createdAt: message.createdAt,
  };

  const io: IOServer = req.app.get('io');
  if (io) io.to(`match:${matchId}`).emit('chat', payload);

  res.status(201).json({ message: payload });
});

// ─── GET /api/matches/:id/chat ────────────────────────────────────────────────
router.get('/:id/chat', async (req: Request, res: Response): Promise<void> => {
  const matchId = pid(req.params.id);
  const limit = Math.min(parseInt(String(req.query.limit ?? '50'), 10), 100);
  const before = req.query.before ? new Date(String(req.query.before)) : new Date();

  const messages = await prisma.chatMessage.findMany({
    where: { matchId, createdAt: { lt: before } },
    include: { user: { select: { name: true } } },
    orderBy: { createdAt: 'desc' },
    take: limit,
  });

  res.json({
    messages: messages.reverse().map((m) => ({
      id: m.id,
      userId: m.userId,
      userName: m.user.name,
      text: m.text,
      createdAt: m.createdAt,
    })),
  });
});

// ─── POST /api/matches/:id/ask ────────────────────────────────────────────────
const AskSchema = z.object({ question: z.string().min(1).max(500) });

router.post('/:id/ask', requireAuth, async (req: Request, res: Response): Promise<void> => {
  const parsed = AskSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.errors[0].message });
    return;
  }
  const { question } = parsed.data;
  const matchId = pid(req.params.id);

  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) { res.status(404).json({ error: 'Match not found' }); return; }

  const context = await buildMatchContext(matchId);
  const answer = await askMatchQuestion(question, context);

  res.json({ answer });
});

// ─── POST /api/matches/:id/simulate (admin only) ─────────────────────────────
router.post('/:id/simulate', requireAdmin, async (req: Request, res: Response): Promise<void> => {
  const matchId = pid(req.params.id);
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) { res.status(404).json({ error: 'Match not found' }); return; }

  const io: IOServer = req.app.get('io');
  startMatchSimulation(matchId, io);
  res.json({ message: `Simulation started for match ${matchId}` });
});

// ─── GET /api/matches/:id/summary ────────────────────────────────────────────
router.get('/:id/summary', async (req: Request, res: Response): Promise<void> => {
  const matchId = pid(req.params.id);
  const summaries = await prisma.inningsSummary.findMany({
    where: { matchId },
    orderBy: { innings: 'asc' },
  });
  res.json({ summaries });
});

export default router;
