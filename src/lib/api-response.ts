import { NextResponse } from "next/server";
import { RateLimitError } from "./rate-limit";
import { RequestGuardError } from "./request-guard";

export function rateLimitResponse(error: RateLimitError) {
  return NextResponse.json(
    {
      message: error.message,
    },
    {
      status: 429,
      headers: {
        "Retry-After": String(Math.max(1, Math.ceil(error.retryAfterMs / 1000))),
      },
    },
  );
}

export function requestGuardResponse(error: RequestGuardError) {
  return NextResponse.json(
    {
      message: error.message,
    },
    { status: error.status },
  );
}

export function optionsResponse(allowedMethods: string[]) {
  const allow = [...new Set([...allowedMethods, "OPTIONS"])].join(", ");

  return new NextResponse(null, {
    status: 204,
    headers: {
      Allow: allow,
      "Access-Control-Allow-Methods": allow,
      "Access-Control-Allow-Headers": "Content-Type",
    },
  });
}
