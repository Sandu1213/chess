import { ChessArena } from "@/components/chess-arena";
import { getSessionUser } from "@/lib/auth";
import { getLeaderboard } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function Home() {
  const user = await getSessionUser();
  const leaderboard = getLeaderboard();

  return <ChessArena initialLeaderboard={leaderboard} initialUser={user} />;
}
