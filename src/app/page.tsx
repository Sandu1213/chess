import { ChessArena } from "@/components/chess-arena";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function Home() {
  const user = await getSessionUser();

  return <ChessArena initialUser={user} />;
}
