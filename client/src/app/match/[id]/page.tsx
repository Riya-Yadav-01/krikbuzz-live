import { notFound } from "next/navigation";
import { getMatch, getBalls, getChatHistory, getLeaderboard, getInningsSummary } from "@/lib/api";
import MatchClient from "@/components/MatchClient";

export default async function MatchPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  try {
    const id = (await params).id;
    const [matchData, ballsData, chatData, leaderboardData, summaryData] = await Promise.all([
      getMatch(id), getBalls(id, -1), getChatHistory(id), getLeaderboard(id), getInningsSummary(id),
    ]);
    return (
      <MatchClient
        matchId={id}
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
