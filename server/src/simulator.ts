/**
 * Ball-by-ball cricket simulator.
 *
 * - Demo match id is determined by the DEMO_MATCH_ID env var (default "demo").
 * - Delivers at least one ball every 3 seconds (configurable via BALL_INTERVAL_MS).
 * - Runs a full 20-over T20 innings per team, then loops forever.
 * - Generates AI commentary asynchronously – never delays the ball fan-out.
 * - Scores predictions after each over completes.
 */

import { prisma } from './lib/prisma';
import { generateBallCommentary, generateInningsSummary } from './lib/gemini';
import type { Server as IOServer } from 'socket.io';

const DEMO_MATCH_ID = process.env.DEMO_MATCH_ID || 'demo';
const BALL_INTERVAL_MS = parseInt(process.env.BALL_INTERVAL_MS || '3000', 10);
const OVERS_PER_INNINGS = parseInt(process.env.OVERS_PER_INNINGS || '20', 10);

// Match data
const TEAMS = [
  { name: 'Mumbai Blasters', batsmen: ['R. Sharma', 'S. Gill', 'V. Kohli', 'S. Iyer', 'H. Pandya', 'K. Patel', 'J. Bumrah', 'M. Shami', 'A. Kumar', 'D. Singh', 'P. Verma'] },
  { name: 'Chennai Kings', batsmen: ['M. Dhoni', 'F. du Plessis', 'D. Conway', 'S. Raina', 'A. Jadeja', 'D. Bravo', 'R. Jadeja', 'M. Theekshana', 'D. Chahar', 'S. Curran', 'M. Siraj'] },
];
const BOWLERS = [
  ['J. Bumrah', 'M. Shami', 'H. Pandya', 'K. Patel', 'P. Verma', 'D. Singh'],
  ['D. Chahar', 'M. Siraj', 'R. Jadeja', 'S. Curran', 'M. Theekshana', 'A. Jadeja'],
];

interface SimState {
  innings: number;
  over: number;        // 1-based
  ball: number;        // 1-6 legal deliveries
  seq: number;
  totalRuns: number;
  totalWickets: number;
  wicketInInnings: number;
  batsmanIdx: number;
  bowlerIdx: number;
  bowlerBallCount: Record<string, number>;
}

// Global simulation intervals
const activeSimulations = new Map<string, ReturnType<typeof setInterval>>();

export async function startSimulator(io: IOServer): Promise<void> {
  // Ensure demo match exists
  const existing = await prisma.match.findUnique({ where: { id: DEMO_MATCH_ID } });
  if (!existing) {
    await prisma.match.create({
      data: {
        id: DEMO_MATCH_ID,
        title: `${TEAMS[0].name} vs ${TEAMS[1].name} – T20 Live Demo`,
        team1: TEAMS[0].name,
        team2: TEAMS[1].name,
        status: 'LIVE',
        currentInnings: 1,
      },
    });
    console.log(`[Simulator] Created demo match: ${DEMO_MATCH_ID}`);
  } else if (existing.status !== 'LIVE') {
    await prisma.match.update({ where: { id: DEMO_MATCH_ID }, data: { status: 'LIVE' } });
  }

  startMatchSimulation(DEMO_MATCH_ID, io);
}

export function startMatchSimulation(matchId: string, io: IOServer): void {
  if (activeSimulations.has(matchId)) {
    clearInterval(activeSimulations.get(matchId)!);
  }

  // Load state from DB (resume if already running)
  loadStateAndRun(matchId, io);
}

async function loadStateAndRun(matchId: string, io: IOServer): Promise<void> {
  const lastBall = await prisma.ball.findFirst({
    where: { matchId },
    orderBy: { seq: 'desc' },
  });

  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) return;

  let state: SimState;

  if (!lastBall) {
    state = {
      innings: 1,
      over: 1,
      ball: 1,
      seq: 0,
      totalRuns: 0,
      totalWickets: 0,
      wicketInInnings: 0,
      batsmanIdx: 0,
      bowlerIdx: 0,
      bowlerBallCount: {},
    };
  } else {
    // Reconstruct state from last ball
    state = {
      innings: lastBall.innings,
      over: lastBall.overNumber,
      ball: lastBall.ballInOver < 6 ? lastBall.ballInOver + 1 : 1,
      seq: lastBall.seq,
      totalRuns: lastBall.totalRuns,
      totalWickets: lastBall.totalWickets,
      wicketInInnings: lastBall.totalWickets,
      batsmanIdx: 0, // will be reset per over
      bowlerIdx: 0,
      bowlerBallCount: {},
    };
    if (lastBall.ballInOver === 6) {
      state.over = lastBall.overNumber + 1;
    }
  }

  const run = async () => {
    try {
      await deliverBall(matchId, state, io);
    } catch (err) {
      console.error('[Simulator] Error:', err);
    }
  };

  const interval = setInterval(run, BALL_INTERVAL_MS);
  activeSimulations.set(matchId, interval);
  console.log(`[Simulator] Started for match ${matchId}, innings ${state.innings}, seq ${state.seq}`);
}

async function deliverBall(matchId: string, state: SimState, io: IOServer): Promise<void> {
  const battingTeam = TEAMS[(state.innings - 1) % 2];
  const bowlingTeamBowlers = BOWLERS[state.innings % 2];

  const batsmanName = battingTeam.batsmen[Math.min(state.batsmanIdx, battingTeam.batsmen.length - 1)];
  const bowlerName = getBowler(state, bowlingTeamBowlers);

  // Random ball outcome
  const outcome = simulateOutcome(state);

  const isExtra = !!outcome.extraType;
  state.totalRuns += outcome.runs + outcome.extras;

  if (outcome.isWicket) {
    state.totalWickets += 1;
    state.wicketInInnings += 1;
    state.batsmanIdx += 1;
  }

  // Advance legal ball counter only for non-extras
  let newBallInOver = state.ball;
  if (!isExtra) {
    // This is a legal delivery – counts toward the over
    newBallInOver = state.ball;
    state.ball += 1;
    if (!state.bowlerBallCount[bowlerName]) state.bowlerBallCount[bowlerName] = 0;
    state.bowlerBallCount[bowlerName] += 1;
  }

  state.seq += 1;

  const ballRecord = await prisma.ball.create({
    data: {
      matchId,
      seq: state.seq,
      innings: state.innings,
      overNumber: state.over,
      ballInOver: newBallInOver,
      batsmanName,
      bowlerName,
      runs: outcome.runs,
      extras: outcome.extras,
      extraType: outcome.extraType ?? null,
      isWicket: outcome.isWicket,
      wicketType: outcome.wicketType ?? null,
      totalRuns: state.totalRuns,
      totalWickets: state.totalWickets,
    },
  });

  // Fan-out IMMEDIATELY (before AI commentary)
  const ballPayload = {
    type: 'ball',
    ...ballRecord,
    commentary: null, // placeholder
  };
  io.to(`match:${matchId}`).emit('ball', ballPayload);

  // Also update scorecard
  io.to(`match:${matchId}`).emit('scorecard', {
    type: 'scorecard',
    matchId,
    innings: state.innings,
    runs: state.totalRuns,
    wickets: state.totalWickets,
    over: state.over,
    ball: isExtra ? state.ball : state.ball - 1,
    seq: state.seq,
  });

  // AI commentary async – update DB and push to clients when ready
  generateBallCommentary({
    batsmanName,
    bowlerName,
    runs: outcome.runs,
    extras: outcome.extras,
    extraType: outcome.extraType,
    isWicket: outcome.isWicket,
    wicketType: outcome.wicketType,
    overNumber: state.over,
    ballInOver: newBallInOver,
    totalRuns: state.totalRuns,
    totalWickets: state.totalWickets,
  }).then(async (commentary) => {
    await prisma.ball.update({ where: { id: ballRecord.id }, data: { commentary } });
    io.to(`match:${matchId}`).emit('commentary', { type: 'commentary', seq: state.seq, commentary });
  });

  // ─── Over complete ───────────────────────────────────────────────────────
  if (!isExtra && state.ball > 6) {
    const completedOver = state.over;
    await scoreOverPredictions(matchId, state.innings, completedOver, io);
    state.over += 1;
    state.ball = 1;
    // Rotate bowler (can't bowl consecutive overs, max 4 overs in T20)
    state.bowlerIdx = (state.bowlerIdx + 1) % bowlingTeamBowlers.length;
  }

  // ─── Innings complete ────────────────────────────────────────────────────
  const maxOvers = OVERS_PER_INNINGS;
  const allOut = state.totalWickets >= 10;
  const oversCompleted = state.over > maxOvers || (state.ball > 6 && state.over === maxOvers);

  if (allOut || (state.over > maxOvers)) {
    // Innings ends
    const inningsBalls = await prisma.ball.findMany({
      where: { matchId, innings: state.innings },
      orderBy: { seq: 'asc' },
    });
    const inningsRuns = state.totalRuns;
    const inningsWickets = state.totalWickets;
    const legalInBall = inningsBalls.filter((b) => !b.extraType).length;
    const inningsOvers = parseFloat(`${Math.floor(legalInBall / 6)}.${legalInBall % 6}`);

    // G2: Innings summary
    generateInningsSummary(state.innings, inningsBalls as Parameters<typeof generateInningsSummary>[1], inningsRuns, inningsWickets, inningsOvers)
      .then(async (summary) => {
        await prisma.inningsSummary.upsert({
          where: { matchId_innings: { matchId, innings: state.innings } },
          create: { matchId, innings: state.innings, summary },
          update: { summary },
        });
        io.to(`match:${matchId}`).emit('inningsSummary', {
          type: 'inningsSummary',
          innings: state.innings,
          summary,
        });
      });

    if (state.innings === 1) {
      // Start innings 2
      state.innings = 2;
      state.over = 1;
      state.ball = 1;
      state.totalRuns = 0;
      state.totalWickets = 0;
      state.wicketInInnings = 0;
      state.batsmanIdx = 0;
      state.bowlerIdx = 0;
      state.bowlerBallCount = {};

      await prisma.match.update({
        where: { id: matchId },
        data: { status: 'INNINGS_BREAK', currentInnings: 2 },
      });
      io.to(`match:${matchId}`).emit('inningsBreak', { type: 'inningsBreak', innings: 2 });

      // Resume after 5 seconds
      setTimeout(async () => {
        await prisma.match.update({ where: { id: matchId }, data: { status: 'LIVE' } });
        io.to(`match:${matchId}`).emit('matchStatus', { type: 'matchStatus', status: 'LIVE' });
      }, 5000);
    } else {
      // Match over – loop the demo by resetting
      await prisma.match.update({ where: { id: matchId }, data: { status: 'COMPLETED' } });
      io.to(`match:${matchId}`).emit('matchStatus', { type: 'matchStatus', status: 'COMPLETED' });

      console.log(`[Simulator] Match ${matchId} completed. Restarting loop in 10s...`);
      setTimeout(async () => {
        // Delete all balls and reset for the next loop
        await prisma.ball.deleteMany({ where: { matchId } });
        await prisma.inningsSummary.deleteMany({ where: { matchId } });
        await prisma.prediction.deleteMany({ where: { matchId } });
        await prisma.match.update({
          where: { id: matchId },
          data: { status: 'LIVE', currentInnings: 1 },
        });

        // Reset state
        state.innings = 1;
        state.over = 1;
        state.ball = 1;
        state.seq = 0;
        state.totalRuns = 0;
        state.totalWickets = 0;
        state.wicketInInnings = 0;
        state.batsmanIdx = 0;
        state.bowlerIdx = 0;
        state.bowlerBallCount = {};

        io.to(`match:${matchId}`).emit('matchStatus', { type: 'matchStatus', status: 'LIVE' });
        console.log(`[Simulator] Match ${matchId} reset. Looping...`);
      }, 10_000);
    }
  }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getBowler(state: SimState, bowlers: string[]): string {
  // Rotate through bowlers, skip anyone with 4 overs already
  const idx = state.bowlerIdx % bowlers.length;
  for (let i = 0; i < bowlers.length; i++) {
    const candidate = bowlers[(idx + i) % bowlers.length];
    if ((state.bowlerBallCount[candidate] || 0) < 24) { // 4 overs = 24 balls
      return candidate;
    }
  }
  return bowlers[idx]; // fallback
}

interface BallOutcome {
  runs: number;
  extras: number;
  extraType?: string;
  isWicket: boolean;
  wicketType?: string;
}

function simulateOutcome(state: SimState): BallOutcome {
  const rand = Math.random();

  // ~4% wide/no-ball
  if (rand < 0.02) return { runs: 0, extras: 1, extraType: 'wide', isWicket: false };
  if (rand < 0.04) return { runs: Math.random() < 0.5 ? 0 : 4, extras: 1, extraType: 'no-ball', isWicket: false };

  // ~8% wicket (less likely in later overs when most wickets are gone)
  const wicketChance = 0.04 + (state.wicketInInnings * 0.005);
  if (rand < 0.04 + wicketChance) {
    const types = ['caught', 'bowled', 'lbw', 'run out', 'stumped', 'caught behind'];
    const wicketType = types[Math.floor(Math.random() * types.length)];
    return { runs: 0, extras: 0, isWicket: true, wicketType };
  }

  // Run distribution (weighted toward 1s and 2s, bursts of 4/6)
  const r = Math.random();
  let runs: number;
  if (r < 0.30) runs = 0;
  else if (r < 0.55) runs = 1;
  else if (r < 0.68) runs = 2;
  else if (r < 0.73) runs = 3;
  else if (r < 0.85) runs = 4;
  else if (r < 0.88) runs = 5;
  else runs = 6;

  return { runs, extras: 0, isWicket: false };
}

/** Score predictions for a completed over. */
async function scoreOverPredictions(
  matchId: string,
  innings: number,
  over: number,
  io: IOServer
): Promise<void> {
  // Calculate runs in this over
  const balls = await prisma.ball.findMany({
    where: { matchId, innings, overNumber: over },
  });
  const overRuns = balls.reduce((sum, b) => sum + b.runs + b.extras, 0);
  const bucket = overRuns <= 5 ? '0-5' : overRuns <= 10 ? '6-10' : '11+';

  // Find all predictions for this over
  const predictions = await prisma.prediction.findMany({
    where: { matchId, innings, over },
  });

  for (const pred of predictions) {
    let score = 0;
    if (pred.bucket === bucket) {
      score = 10;
    } else {
      // Adjacent bucket = 3 points
      const buckets = ['0-5', '6-10', '11+'];
      const diff = Math.abs(buckets.indexOf(pred.bucket) - buckets.indexOf(bucket));
      if (diff === 1) score = 3;
    }

    await prisma.prediction.update({
      where: { id: pred.id },
      data: { score, locked: true },
    });
  }

  // Push leaderboard update
  io.to(`match:${matchId}`).emit('leaderboardUpdate', {
    type: 'leaderboardUpdate',
    over,
    overRuns,
    bucket,
  });
}
