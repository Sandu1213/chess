import { NextRequest, NextResponse } from "next/server";
import { optionsResponse, rateLimitResponse, requestGuardResponse } from "@/lib/api-response";
import { getSessionUserFromRequest } from "@/lib/auth";
import { buildLobbyResponse, createRoomForUser } from "@/lib/pvp";
import { RateLimitError, enforceRateLimit } from "@/lib/rate-limit";
import { RequestGuardError, assertTrustedMutationRequest } from "@/lib/request-guard";

export const runtime = "nodejs";

function unauthorizedResponse() {
  return NextResponse.json(
    {
      message: "请先登录后进入真人对战。",
    },
    { status: 401 },
  );
}

export function OPTIONS() {
  return optionsResponse(["GET", "POST"]);
}

export async function GET(request: NextRequest) {
  const sessionUser = getSessionUserFromRequest(request);

  if (!sessionUser) {
    return unauthorizedResponse();
  }

  try {
    return NextResponse.json(buildLobbyResponse(sessionUser.id));
  } catch (error) {
    const message = error instanceof Error ? error.message : "无法读取真人对战大厅。";

    return NextResponse.json(
      {
        message,
      },
      { status: 400 },
    );
  }
}

export async function POST(request: NextRequest) {
  const sessionUser = getSessionUserFromRequest(request);

  if (!sessionUser) {
    return unauthorizedResponse();
  }

  try {
    assertTrustedMutationRequest(request);

    enforceRateLimit(
      {
        bucket: "pvp-room-create",
        key: sessionUser.id,
        limit: 30,
        windowMs: 10 * 60_000,
      },
      "创建房间过于频繁，请稍后再试。",
    );

    const room = createRoomForUser(sessionUser);

    return NextResponse.json({
      room,
    });
  } catch (error) {
    if (error instanceof RequestGuardError) {
      return requestGuardResponse(error);
    }

    if (error instanceof RateLimitError) {
      return rateLimitResponse(error);
    }

    const message = error instanceof Error ? error.message : "创建房间失败。";

    return NextResponse.json(
      {
        message,
      },
      { status: 400 },
    );
  }
}
