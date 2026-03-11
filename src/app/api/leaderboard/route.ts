import { NextResponse } from "next/server";
import { getLeaderboard } from "@/lib/store";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({
    leaderboard: getLeaderboard(),
  });
}
