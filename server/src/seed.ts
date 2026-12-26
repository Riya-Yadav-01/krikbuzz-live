/**
 * Seeds the database with an admin user and the demo match.
 * Run: npx ts-node src/seed.ts
 */
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { prisma } from './lib/prisma';

async function seed() {
  console.log('[Seed] Seeding database...');

  // Admin user
  const adminEmail = process.env.ADMIN_EMAIL || 'admin@krikbuzz.live';
  const adminPassword = process.env.ADMIN_PASSWORD || 'Admin@123';
  const adminHash = await bcrypt.hash(adminPassword, 12);

  const admin = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      email: adminEmail,
      passwordHash: adminHash,
      name: 'Krikbuzz Admin',
      role: 'ADMIN',
    },
  });
  console.log(`[Seed] Admin user: ${admin.email}`);

  // Demo match (simulator will start it)
  const demoMatchId = process.env.DEMO_MATCH_ID || 'demo';
  const demo = await prisma.match.upsert({
    where: { id: demoMatchId },
    update: {},
    create: {
      id: demoMatchId,
      title: 'Mumbai Blasters vs Chennai Kings – T20 Live Demo',
      team1: 'Mumbai Blasters',
      team2: 'Chennai Kings',
      status: 'LIVE',
      currentInnings: 1,
    },
  });
  console.log(`[Seed] Demo match: ${demo.id} – ${demo.title}`);

  // A sample fan user
  const fanHash = await bcrypt.hash('Fan@12345', 12);
  const fan = await prisma.user.upsert({
    where: { email: 'fan@krikbuzz.live' },
    update: {},
    create: {
      email: 'fan@krikbuzz.live',
      passwordHash: fanHash,
      name: 'Cricket Fan',
      role: 'FAN',
    },
  });
  console.log(`[Seed] Fan user: ${fan.email}`);

  console.log('[Seed] Done!');
  await prisma.$disconnect();
}

seed().catch((e) => {
  console.error(e);
  process.exit(1);
});
