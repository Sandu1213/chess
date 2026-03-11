import { NextRequest, NextResponse } from "next/server";
import { getSessionUserFromRequest } from "@/lib/auth";
import { getRequestIp } from "@/lib/ip";
import { getLeaderboard, incrementUserScore } from "@/lib/store";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const sessionUser = getSessionUserFromRequest(request);

  if (!sessionUser) {
    return NextResponse.json(
      {
        message: "请先登录后再累计积分。",
      },
      { status: 401 },
    );
  }

  try {
    const ip = getRequestIp(request);
    const user = incrementUserScore(sessionUser.id, ip);
    const leaderboard = getLeaderboard();

    return NextResponse.json({
      leaderboard,
      user,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "积分更新失败。";

    return NextResponse.json(
      {
        message,
      },
      { status: 400 },
    );
  }
}
