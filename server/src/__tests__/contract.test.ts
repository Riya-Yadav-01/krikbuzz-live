/**
 * Contract tests – verify the required API surface without a live database.
 * Uses supertest against the Express app with Prisma mocked.
 */

jest.mock('../lib/prisma', () => ({
  prisma: {
    user: {
      findUnique: jest.fn(),
      create: jest.fn(),
    },
    match: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
    },
    ball: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      count: jest.fn(),
    },
    prediction: {
      findMany: jest.fn(),
      upsert: jest.fn(),
    },
    chatMessage: {
      findMany: jest.fn(),
      create: jest.fn(),
    },
    inningsSummary: {
      findMany: jest.fn(),
    },
    $connect: jest.fn(),
    $disconnect: jest.fn(),
  },
}));

jest.mock('../lib/gemini', () => ({
  generateBallCommentary: jest.fn().mockResolvedValue('Great shot!'),
  moderateMessage: jest.fn().mockResolvedValue({ blocked: false }),
  askMatchQuestion: jest.fn().mockResolvedValue('The top scorer is R. Sharma with 45 runs.'),
}));

import request from 'supertest';
import app from '../app';
import { prisma } from '../lib/prisma';
import bcrypt from 'bcryptjs';
import { signToken } from '../lib/jwt';

const mockPrisma = prisma as jest.Mocked<typeof prisma>;

describe('GET /api/health', () => {
  it('returns { status: "ok" }', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });
});

describe('POST /api/auth/signup', () => {
  it('creates a user and returns token + user', async () => {
    (mockPrisma.user.findUnique as jest.Mock).mockResolvedValue(null);
    (mockPrisma.user.create as jest.Mock).mockResolvedValue({
      id: 'user-1',
      email: 'test@example.com',
      name: 'Test User',
      role: 'FAN',
      createdAt: new Date(),
    });

    const res = await request(app).post('/api/auth/signup').send({
      email: 'test@example.com',
      password: 'password123',
      name: 'Test User',
    });

    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty('token');
    expect(res.body.user).toMatchObject({ email: 'test@example.com', role: 'FAN' });
    expect(res.body.user).not.toHaveProperty('passwordHash');
  });

  it('rejects duplicate email with 409', async () => {
    (mockPrisma.user.findUnique as jest.Mock).mockResolvedValue({ id: 'existing' });
    const res = await request(app).post('/api/auth/signup').send({
      email: 'dup@example.com',
      password: 'password123',
      name: 'Dup',
    });
    expect(res.status).toBe(409);
  });

  it('rejects short password with 400', async () => {
    const res = await request(app).post('/api/auth/signup').send({
      email: 'x@x.com',
      password: '123',
      name: 'X',
    });
    expect(res.status).toBe(400);
  });
});

describe('POST /api/auth/login', () => {
  it('returns token on valid credentials', async () => {
    const hash = await bcrypt.hash('password123', 1);
    (mockPrisma.user.findUnique as jest.Mock).mockResolvedValue({
      id: 'user-1',
      email: 'test@example.com',
      passwordHash: hash,
      name: 'Test',
      role: 'FAN',
      createdAt: new Date(),
    });

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'test@example.com', password: 'password123' });
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('token');
  });

  it('rejects wrong password with 401', async () => {
    const hash = await bcrypt.hash('correct', 1);
    (mockPrisma.user.findUnique as jest.Mock).mockResolvedValue({
      id: 'u1',
      email: 't@t.com',
      passwordHash: hash,
      name: 'T',
      role: 'FAN',
      createdAt: new Date(),
    });
    const res = await request(app).post('/api/auth/login').send({ email: 't@t.com', password: 'wrong' });
    expect(res.status).toBe(401);
  });
});

describe('GET /api/matches', () => {
  it('returns matches array', async () => {
    (mockPrisma.match.findMany as jest.Mock).mockResolvedValue([]);
    const res = await request(app).get('/api/matches');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('matches');
    expect(Array.isArray(res.body.matches)).toBe(true);
  });
});

describe('GET /api/matches/:id/balls', () => {
  it('returns balls array with since filter', async () => {
    (mockPrisma.ball.findMany as jest.Mock).mockResolvedValue([
      { id: 'b1', seq: 5, matchId: 'demo', runs: 4 },
    ]);
    const res = await request(app).get('/api/matches/demo/balls?since=4');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('balls');
    expect(res.body.balls[0].seq).toBe(5);
  });
});

describe('POST /api/matches/:id/predictions – auth required', () => {
  it('returns 401 without token', async () => {
    const res = await request(app)
      .post('/api/matches/demo/predictions')
      .send({ innings: 1, over: 1, bucket: '0-5' });
    expect(res.status).toBe(401);
  });

  it('creates prediction with valid token', async () => {
    (mockPrisma.match.findUnique as jest.Mock).mockResolvedValue({ id: 'demo', status: 'LIVE' });
    (mockPrisma.ball.findFirst as jest.Mock).mockResolvedValue(null); // over not started
    (mockPrisma.prediction.upsert as jest.Mock).mockResolvedValue({
      id: 'pred-1',
      userId: 'user-1',
      matchId: 'demo',
      innings: 1,
      over: 1,
      bucket: '0-5',
      locked: false,
    });

    const token = signToken({ userId: 'user-1', role: 'FAN' });
    const res = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${token}`)
      .send({ innings: 1, over: 1, bucket: '0-5' });
    expect(res.status).toBe(201);
    expect(res.body.prediction.bucket).toBe('0-5');
  });

  it('rejects prediction when over has started', async () => {
    (mockPrisma.match.findUnique as jest.Mock).mockResolvedValue({ id: 'demo' });
    (mockPrisma.ball.findFirst as jest.Mock).mockResolvedValue({ id: 'ball-1' }); // over started

    const token = signToken({ userId: 'user-1', role: 'FAN' });
    const res = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${token}`)
      .send({ innings: 1, over: 1, bucket: '6-10' });
    expect(res.status).toBe(409);
  });
});

describe('GET /api/matches/:id/leaderboard', () => {
  it('returns leaderboard array', async () => {
    (mockPrisma.prediction.findMany as jest.Mock).mockResolvedValue([]);
    const res = await request(app).get('/api/matches/demo/leaderboard');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('leaderboard');
  });
});

describe('POST /api/matches/:id/chat', () => {
  it('requires auth', async () => {
    const res = await request(app).post('/api/matches/demo/chat').send({ text: 'Hello' });
    expect(res.status).toBe(401);
  });

  it('blocks abusive messages with 422', async () => {
    const { moderateMessage } = require('../lib/gemini');
    (moderateMessage as jest.Mock).mockResolvedValueOnce({ blocked: true, reason: 'Abusive language' });
    (mockPrisma.match.findUnique as jest.Mock).mockResolvedValue({ id: 'demo' });

    const token = signToken({ userId: 'user-1', role: 'FAN' });
    const res = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'some abusive text' });
    expect(res.status).toBe(422);
  });
});

describe('POST /api/matches/:id/ask', () => {
  it('requires auth', async () => {
    const res = await request(app).post('/api/matches/demo/ask').send({ question: 'Who is top scorer?' });
    expect(res.status).toBe(401);
  });

  it('returns an answer', async () => {
    (mockPrisma.match.findUnique as jest.Mock).mockResolvedValue({ id: 'demo', title: 'Demo', team1: 'A', team2: 'B', status: 'LIVE' });
    (mockPrisma.ball.findMany as jest.Mock).mockResolvedValue([]);

    const token = signToken({ userId: 'user-1', role: 'FAN' });
    const res = await request(app)
      .post('/api/matches/demo/ask')
      .set('Authorization', `Bearer ${token}`)
      .send({ question: 'Who is the top scorer?' });
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('answer');
  });
});

describe('POST /api/matches/:id/simulate – admin only', () => {
  it('returns 403 for a fan', async () => {
    const token = signToken({ userId: 'user-1', role: 'FAN' });
    const res = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(403);
  });
});
