import type { NextRequest } from "next/server";

export class RequestGuardError extends Error {
  readonly status: number;

  constructor(message: string, status = 403) {
    super(message);
    this.name = "RequestGuardError";
    this.status = status;
  }
}

function isSafeMethod(method: string) {
  return method === "GET" || method === "HEAD" || method === "OPTIONS";
}

function matchesOrigin(expectedOrigin: string, candidate: string | null) {
  if (!candidate) {
    return false;
  }

  try {
    return new URL(candidate).origin === expectedOrigin;
  } catch {
    return false;
  }
}

function isTrustedFetchSite(value: string | null) {
  return value === "same-origin" || value === "same-site" || value === "none";
}

export function assertTrustedMutationRequest(
  request: Pick<NextRequest, "method" | "headers" | "nextUrl">,
) {
  if (isSafeMethod(request.method.toUpperCase())) {
    return;
  }

  const expectedOrigin = request.nextUrl.origin;
  const origin = request.headers.get("origin");

  if (origin) {
    if (origin !== expectedOrigin) {
      throw new RequestGuardError("请求来源校验失败。", 403);
    }

    return;
  }

  if (matchesOrigin(expectedOrigin, request.headers.get("referer"))) {
    return;
  }

  if (isTrustedFetchSite(request.headers.get("sec-fetch-site"))) {
    return;
  }

  throw new RequestGuardError("请求来源校验失败。", 403);
}
