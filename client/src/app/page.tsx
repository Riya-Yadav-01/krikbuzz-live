import Link from 'next/link';
import { getMatches } from '@/lib/api';
import { Match } from '@/lib/types';
import MatchCard from '@/components/MatchCard';

export const revalidate = 10;

async function fetchMatches(): Promise<Match[]> {
  try {
    const { matches } = await getMatches();
    return matches;
  } catch {
    return [];
  }
}

export default async function HomePage() {
  const matches = await fetchMatches();

  return (
    <div>
      <section className="mb-6">
        <h1 className="text-2xl font-bold text-green-400 mb-1">🏏 Krikbuzz Live</h1>
        <p className="text-gray-400 text-sm">Live scores · AI commentary · Predictions · Fan chat</p>
      </section>

      {matches.length === 0 ? (
        <div className="text-center py-16 text-gray-500">
          <p className="text-4xl mb-3">🏏</p>
          <p className="font-medium">No matches yet.</p>
          <p className="text-sm mt-1">The demo match starts automatically when the server runs.</p>
        </div>
      ) : (
        <ul className="space-y-3" aria-label="Matches">
          {matches.map((m) => (
            <li key={m.id}>
              <Link href={`/match/${m.id}`} aria-label={`View ${m.title}`}>
                <MatchCard match={m} />
              </Link>
            </li>
          ))}
        </ul>
      )}

      <section className="mt-10 p-4 bg-gray-900 rounded-xl border border-gray-800">
        <h2 className="font-semibold text-green-400 mb-2">Demo credentials</h2>
        <div className="text-sm text-gray-300 space-y-1">
          <p><span className="text-gray-500">Fan:</span> fan@krikbuzz.live / Fan@12345</p>
          <p><span className="text-gray-500">Admin:</span> admin@krikbuzz.live / Admin@123</p>
        </div>
      </section>
    </div>
  );
}
