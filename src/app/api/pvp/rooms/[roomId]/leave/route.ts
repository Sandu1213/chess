import { NextRequest, NextResponse } from "next/server";
import { optionsResponse, rateLimitResponse, requestGuardResponse } from "@/lib/api-response";
import { getSessionUserFromRequest } from "@/lib/auth";
import { leaveRoomForUser } from "@/lib/pvp";
import { RateLimitError, enforceRateLimit } from "@/lib/rate-limit";
import { RequestGuardError, assertTrustedMutationRequest } from "@/lib/request-guard";

export const runtime = "nodejs";

export function OPTIONS() {
  return optionsResponse(["POST"]);
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ roomId: string }> },
) {
  const sessionUser = getSessionUserFromRequest(request);

  if (!sessionUser) {
    return NextResponse.json(
      {
        message: "请先登录后进入真人对战。",
      },
      { status: 401 },
    );
  }

  try {
    assertTrustedMutationRequest(request);

    const { roomId } = await context.params;
    enforceRateLimit(
      {
        bucket: "pvp-room-leave",
        key: `${sessionUser.id}:${roomId.toUpperCase()}`,
        limit: 60,
        windowMs: 10 * 60_000,
      },
      "离开房间请求过于频繁，请稍后再试。",
    );

    return NextResponse.json(leaveRoomForUser(roomId, sessionUser.id));
  } catch (error) {
    if (error instanceof RequestGuardError) {
      return requestGuardResponse(error);
    }

    if (error instanceof RateLimitError) {
      return rateLimitResponse(error);
    }

    const message = error instanceof Error ? error.message : "离开房间失败。";

    return NextResponse.json(
      {
        message,
      },
      { status: 400 },
    );
  }
}
