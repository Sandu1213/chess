import { NextRequest, NextResponse } from "next/server";
import { optionsResponse, rateLimitResponse, requestGuardResponse } from "@/lib/api-response";
import { getSessionUserFromRequest } from "@/lib/auth";
import { getRequestIp } from "@/lib/ip";
import { claimPracticeWin } from "@/lib/practice";
import { RateLimitError, enforceRateLimit } from "@/lib/rate-limit";
import { RequestGuardError, assertTrustedMutationRequest } from "@/lib/request-guard";

export const runtime = "nodejs";

export function OPTIONS() {
  return optionsResponse(["POST"]);
}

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
    assertTrustedMutationRequest(request);

    const body = (await request.json()) as {
      sessionId?: string;
    };

    enforceRateLimit(
      {
        bucket: "practice-win-claim",
        key: `${sessionUser.id}:${body.sessionId ?? "unknown"}`,
        limit: 12,
        windowMs: 10 * 60_000,
      },
      "领奖请求过于频繁，请稍后再试。",
    );

    if (!body.sessionId) {
      return NextResponse.json(
        {
          message: "缺少练习对局编号。",
        },
        { status: 400 },
      );
    }

    const user = claimPracticeWin(body.sessionId, sessionUser.id, getRequestIp(request));

    return NextResponse.json({
      user,
    });
  } catch (error) {
    if (error instanceof RequestGuardError) {
      return requestGuardResponse(error);
    }

    if (error instanceof RateLimitError) {
      return rateLimitResponse(error);
    }

    const message = error instanceof Error ? error.message : "积分更新失败。";

    return NextResponse.json(
      {
        message,
      },
      { status: 400 },
    );
  }
}
