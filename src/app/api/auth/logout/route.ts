import { NextRequest, NextResponse } from "next/server";
import { optionsResponse, rateLimitResponse, requestGuardResponse } from "@/lib/api-response";
import {
  clearSession,
  getSessionIdFromRequest,
  getSessionUserFromRequest,
  revokeSessionFromRequest,
} from "@/lib/auth";
import { getRequestIp } from "@/lib/ip";
import { disconnectUser } from "@/lib/pvp";
import { RateLimitError, enforceRateLimit } from "@/lib/rate-limit";
import { RequestGuardError, assertTrustedMutationRequest } from "@/lib/request-guard";

export const runtime = "nodejs";

export function OPTIONS() {
  return optionsResponse(["POST"]);
}

export async function POST(request: NextRequest) {
  try {
    assertTrustedMutationRequest(request);

    const rateKey = getSessionIdFromRequest(request) ?? getRequestIp(request);
    enforceRateLimit(
      {
        bucket: "auth-logout",
        key: rateKey,
        limit: 30,
        windowMs: 10 * 60_000,
      },
      "退出请求过于频繁，请稍后再试。",
    );

    const sessionUser = getSessionUserFromRequest(request);
    revokeSessionFromRequest(request);

    if (sessionUser) {
      disconnectUser(sessionUser.id);
    }

    const response = NextResponse.json({
      ok: true,
    });

    clearSession(response);

    return response;
  } catch (error) {
    if (error instanceof RequestGuardError) {
      return requestGuardResponse(error);
    }

    if (error instanceof RateLimitError) {
      return rateLimitResponse(error);
    }

    const message = error instanceof Error ? error.message : "退出失败。";

    return NextResponse.json(
      {
        message,
      },
      { status: 400 },
    );
  }
}
