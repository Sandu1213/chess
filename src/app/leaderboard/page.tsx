import { redirect } from "next/navigation";
import { LeaderboardPage } from "@/components/leaderboard-page";
import { getSessionUser } from "@/lib/auth";
import { getLeaderboard } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function LeaderboardRoute() {
  const user = await getSessionUser();

  if (!user) {
    redirect("/?auth=login&redirect=/leaderboard");
  }

  const entries = getLeaderboard();

  return <LeaderboardPage initialEntries={entries} user={user} />;
}
