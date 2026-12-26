import 'dotenv/config';
import { createServer } from 'http';
import app from './app';
import { initSocketServer } from './socket';
import { prisma } from './lib/prisma';
import { startSimulator } from './simulator';

const PORT = parseInt(process.env.PORT || '3001', 10);

async function main() {
  // Verify DB connection
  await prisma.$connect();
  console.log('[DB] Connected');

  const httpServer = createServer(app);
  const io = initSocketServer(httpServer);

  // Attach io to app for use in routes
  app.set('io', io);

  httpServer.listen(PORT, () => {
    console.log(`[Server] Krikbuzz Live running on http://localhost:${PORT}`);
  });

  // Start the always-live demo simulator
  startSimulator(io);
}

main().catch((err) => {
  console.error('[Fatal]', err);
  process.exit(1);
});
