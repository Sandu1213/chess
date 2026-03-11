import { NextRequest, NextResponse } from "next/server";
import { getSessionUserFromRequest } from "@/lib/auth";
import { getLeaderboard } from "@/lib/store";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const sessionUser = getSessionUserFromRequest(request);

  if (!sessionUser) {
    return NextResponse.json(
      {
        message: "请先登录后查看排行榜。",
      },
      { status: 401 },
    );
  }

  return NextResponse.json({
    leaderboard: getLeaderboard(),
  });
}
