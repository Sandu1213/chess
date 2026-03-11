import { NextRequest, NextResponse } from "next/server";
import { applySession } from "@/lib/auth";
import { getRequestIp } from "@/lib/ip";
import { getLeaderboard, registerUser } from "@/lib/store";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      nickname?: string;
      password?: string;
    };
    const ip = getRequestIp(request);
    const user = registerUser(body.nickname ?? "", body.password ?? "", ip);
    const leaderboard = getLeaderboard();
    const response = NextResponse.json({
      leaderboard,
      user,
    });

    applySession(response, user);

    return response;
  } catch (error) {
    const message = error instanceof Error ? error.message : "注册失败。";

    return NextResponse.json(
      {
        message,
      },
      { status: 400 },
    );
  }
}
