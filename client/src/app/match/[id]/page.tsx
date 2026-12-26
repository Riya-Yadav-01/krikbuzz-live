import { notFound } from 'next/navigation';
import { getMatch, getBalls, getChatHistory, getLeaderboard, getInningsSummary } from '@/lib/api';
import MatchClient from '@/components/MatchClient';

interface PageProps {
  params: { id: string };
}

export async function generateMetadata({ params }: PageProps) {
  try {
    const { match } = await getMatch(params.id);
    return { title: `${match.title} – Krikbuzz Live` };
  } catch {
    return { title: 'Match – Krikbuzz Live' };
  }
}

export default async function MatchPage({ params }: PageProps) {
  try {
    const [matchData, ballsData, chatData, leaderboardData, summaryData] = await Promise.all([
      getMatch(params.id),
      getBalls(params.id, -1),
      getChatHistory(params.id),
      getLeaderboard(params.id),
      getInningsSummary(params.id),
    ]);

    return (
      <MatchClient
        matchId={params.id}
        initialMatch={matchData.match}
        initialScorecard={matchData.scorecard}
        initialBalls={ballsData.balls}
        initialChat={chatData.messages}
        initialLeaderboard={leaderboardData.leaderboard}
        initialSummaries={summaryData.summaries}
      />
    );
  } catch {
    notFound();
  }
}
