/**
 * Build a text summary of the match from the database.
 * This is passed to the AI as the ONLY source of truth for "Ask the match".
 * No invented numbers – everything comes from Prisma queries.
 */

import { prisma } from './prisma';

export async function buildMatchContext(matchId: string): Promise<string> {
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) return 'Match not found.';

  const balls = await prisma.ball.findMany({
    where: { matchId },
    orderBy: { seq: 'asc' },
  });

  if (balls.length === 0) return `Match: ${match.title} (${match.team1} vs ${match.team2}). No balls bowled yet.`;

  const lastBall = balls[balls.length - 1];
  const legalBalls = balls.filter((b) => !b.extraType).length;
  const oversCompleted = Math.floor(legalBalls / 6);
  const ballsInCurrentOver = legalBalls % 6;
  const runRate = legalBalls > 0 ? (lastBall.totalRuns / (legalBalls / 6)).toFixed(2) : '0.00';

  // Per-batsman stats
  const batsmanRuns: Record<string, number> = {};
  const batsmanBalls: Record<string, number> = {};
  const batsmanFours: Record<string, number> = {};
  const batsmanSixes: Record<string, number> = {};

  // Per-bowler stats
  const bowlerRuns: Record<string, number> = {};
  const bowlerBalls: Record<string, number> = {};
  const bowlerWickets: Record<string, number> = {};

  // Over-by-over runs
  const overRuns: Record<string, number> = {};

  for (const b of balls) {
    if (!b.extraType) {
      // Legal ball
      batsmanRuns[b.batsmanName] = (batsmanRuns[b.batsmanName] || 0) + b.runs;
      batsmanBalls[b.batsmanName] = (batsmanBalls[b.batsmanName] || 0) + 1;
      if (b.runs === 4) batsmanFours[b.batsmanName] = (batsmanFours[b.batsmanName] || 0) + 1;
      if (b.runs === 6) batsmanSixes[b.batsmanName] = (batsmanSixes[b.batsmanName] || 0) + 1;

      bowlerRuns[b.bowlerName] = (bowlerRuns[b.bowlerName] || 0) + b.runs;
      bowlerBalls[b.bowlerName] = (bowlerBalls[b.bowlerName] || 0) + 1;
    }
    if (b.isWicket) {
      bowlerWickets[b.bowlerName] = (bowlerWickets[b.bowlerName] || 0) + 1;
    }
    const overKey = `${b.overNumber}`;
    overRuns[overKey] = (overRuns[overKey] || 0) + b.runs;
  }

  const batsmanLines = Object.entries(batsmanRuns)
    .sort((a, b) => b[1] - a[1])
    .map(([name, runs]) => {
      const balls2 = batsmanBalls[name] || 0;
      const sr = balls2 > 0 ? ((runs / balls2) * 100).toFixed(1) : '0.0';
      return `  ${name}: ${runs} runs off ${balls2} balls (SR ${sr}, 4s: ${batsmanFours[name] || 0}, 6s: ${batsmanSixes[name] || 0})`;
    })
    .join('\n');

  const bowlerLines = Object.entries(bowlerBalls)
    .map(([name, balls2]) => {
      const overs2 = `${Math.floor(balls2 / 6)}.${balls2 % 6}`;
      const runs = bowlerRuns[name] || 0;
      const wkts = bowlerWickets[name] || 0;
      return `  ${name}: ${overs2} overs, ${runs} runs, ${wkts} wickets`;
    })
    .join('\n');

  const wickets = balls
    .filter((b) => b.isWicket)
    .map((b) => `  Over ${b.overNumber}.${b.ballInOver}: ${b.batsmanName} ${b.wicketType || 'out'} b ${b.bowlerName}`)
    .join('\n');

  return `MATCH: ${match.title}
TEAMS: ${match.team1} vs ${match.team2}
STATUS: ${match.status}
INNINGS: ${lastBall.innings}
SCORE: ${lastBall.totalRuns}/${lastBall.totalWickets} in ${oversCompleted}.${ballsInCurrentOver} overs
RUN RATE: ${runRate}

BATTING:
${batsmanLines || '  (no data)'}

BOWLING:
${bowlerLines || '  (no data)'}

WICKETS:
${wickets || '  None yet'}

RECENT BALLS (last 12):
${balls
  .slice(-12)
  .map((b) => `  Over ${b.overNumber}.${b.ballInOver}: ${b.runs}${b.extraType ? `+${b.extraType}` : ''}${b.isWicket ? ' WICKET' : ''}`)
  .join('\n')}`;
}
