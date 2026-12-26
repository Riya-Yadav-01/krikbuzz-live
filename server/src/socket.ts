import { Server as HTTPServer } from 'http';
import { Server as IOServer, Socket } from 'socket.io';
import { verifyToken } from './lib/jwt';
import { prisma } from './lib/prisma';

export function initSocketServer(httpServer: HTTPServer): IOServer {
  const allowedOrigins = (process.env.CORS_ORIGINS || 'http://localhost:3000').split(',');

  const io = new IOServer(httpServer, {
    path: '/ws',
    cors: {
      origin: allowedOrigins,
      credentials: true,
    },
    // Tune for high-concurrency
    pingTimeout: 60_000,
    pingInterval: 25_000,
    transports: ['websocket', 'polling'],
  });

  io.on('connection', async (socket: Socket) => {
    const { matchId, since, token } = socket.handshake.query as {
      matchId?: string;
      since?: string;
      token?: string;
    };

    if (!matchId) {
      socket.emit('error', { message: 'matchId required' });
      socket.disconnect();
      return;
    }

    // Optionally authenticate – required for chat/predictions but not for watching
    if (token) {
      try {
        const payload = verifyToken(token);
        (socket as Socket & { user?: object }).user = payload;
      } catch {
        // proceed as guest
      }
    }

    // Join the match room
    socket.join(`match:${matchId}`);
    console.log(`[WS] ${socket.id} joined match:${matchId}`);

    // Replay missed balls (reconnect)
    const sinceSeq = parseInt(since || '-1', 10);
    if (!isNaN(sinceSeq) && sinceSeq >= 0) {
      try {
        const missedBalls = await prisma.ball.findMany({
          where: { matchId, seq: { gt: sinceSeq } },
          orderBy: { seq: 'asc' },
          take: 500,
        });
        for (const ball of missedBalls) {
          socket.emit('ball', { type: 'ball', ...ball });
        }
        if (missedBalls.length > 0) {
          console.log(`[WS] Replayed ${missedBalls.length} missed balls to ${socket.id}`);
        }
      } catch (err) {
        console.error('[WS] Replay error:', err);
      }
    }

    // Send current scorecard on connect
    try {
      const lastBall = await prisma.ball.findFirst({
        where: { matchId },
        orderBy: { seq: 'desc' },
      });
      const match = await prisma.match.findUnique({ where: { id: matchId } });
      if (match) {
        socket.emit('scorecard', {
          type: 'scorecard',
          matchId,
          status: match.status,
          runs: lastBall?.totalRuns ?? 0,
          wickets: lastBall?.totalWickets ?? 0,
          seq: lastBall?.seq ?? -1,
        });
      }
    } catch {}

    socket.on('disconnect', (reason) => {
      console.log(`[WS] ${socket.id} disconnected: ${reason}`);
    });
  });

  return io;
}
