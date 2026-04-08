import { NextRequest, NextResponse } from "next/server";
import { optionsResponse, rateLimitResponse, requestGuardResponse } from "@/lib/api-response";
import { applySession } from "@/lib/auth";
import { getRequestIp } from "@/lib/ip";
import { RateLimitError, enforceRateLimit, resetRateLimit } from "@/lib/rate-limit";
import { RequestGuardError, assertTrustedMutationRequest } from "@/lib/request-guard";
import { registerUser } from "@/lib/store";

export const runtime = "nodejs";

export function OPTIONS() {
  return optionsResponse(["POST"]);
}

export async function POST(request: NextRequest) {
  const ip = getRequestIp(request);

  try {
    assertTrustedMutationRequest(request);

    enforceRateLimit(
      {
        bucket: "auth-register",
        key: ip,
        limit: 6,
        windowMs: 10 * 60_000,
      },
      "注册请求过于频繁，请稍后再试。",
    );

    const body = (await request.json()) as {
      nickname?: string;
      password?: string;
    };

    const user = registerUser(body.nickname ?? "", body.password ?? "", ip);
    resetRateLimit("auth-register", ip);

    const response = NextResponse.json({
      user,
    });

    applySession(response, user);

    return response;
  } catch (error) {
    if (error instanceof RequestGuardError) {
      return requestGuardResponse(error);
    }

    if (error instanceof RateLimitError) {
      return rateLimitResponse(error);
    }

    const message = error instanceof Error ? error.message : "注册失败。";

    return NextResponse.json(
      {
        message,
      },
      { status: 400 },
    );
  }
}
