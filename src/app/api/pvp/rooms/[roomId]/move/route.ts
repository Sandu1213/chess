import { NextRequest, NextResponse } from "next/server";
import { optionsResponse, rateLimitResponse, requestGuardResponse } from "@/lib/api-response";
import { getSessionUserFromRequest } from "@/lib/auth";
import { submitRoomMove } from "@/lib/pvp";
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
    const body = (await request.json()) as {
      from?: string;
      to?: string;
      promotion?: string;
    };

    enforceRateLimit(
      {
        bucket: "pvp-room-move",
        key: `${sessionUser.id}:${roomId.toUpperCase()}`,
        limit: 240,
        windowMs: 10 * 60_000,
      },
      "落子请求过于频繁，请稍后再试。",
    );

    return NextResponse.json(
      submitRoomMove(roomId, sessionUser.id, {
        from: body.from ?? "",
        to: body.to ?? "",
        promotion: body.promotion,
      }),
    );
  } catch (error) {
    if (error instanceof RequestGuardError) {
      return requestGuardResponse(error);
    }

    if (error instanceof RateLimitError) {
      return rateLimitResponse(error);
    }

    const message = error instanceof Error ? error.message : "落子失败。";
    const status =
      message === "房间不存在或已关闭。"
        ? 404
        : message === "你不在这个房间中。"
          ? 403
          : 400;

    return NextResponse.json(
      {
        message,
      },
      { status },
    );
  }
}
