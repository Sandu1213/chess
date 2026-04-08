import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import {
  clientIdentityCookieName,
  clientIdentityHeaderName,
  createClientIdentity,
  normalizeClientIdentity,
} from "./overrides/lib/client-identity";

process.env.TRUST_PROXY_HEADERS = "true";

const clientIdentityMaxAgeSeconds = 60 * 60 * 24 * 30;

function isSafeMethod(method: string) {
  return method === "GET" || method === "HEAD" || method === "OPTIONS";
}

function parseOrigin(value: string | null) {
  if (!value) {
    return null;
  }

  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

function getPublicOrigin(request: NextRequest) {
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");

  if (!host) {
    return null;
  }

  const forwardedProto = request.headers.get("x-forwarded-proto");
  const protocol = forwardedProto?.split(",")[0]?.trim() || request.nextUrl.protocol.replace(/:$/, "");

  return `${protocol}://${host}`;
}

function rewriteReferer(expectedOrigin: string, referer: string | null) {
  if (!referer) {
    return null;
  }

  try {
    const refererUrl = new URL(referer);
    const rewrittenUrl = new URL(
      `${refererUrl.pathname}${refererUrl.search}${refererUrl.hash}`,
      expectedOrigin,
    );

    return rewrittenUrl.toString();
  } catch {
    return null;
  }
}

function normalizeIp(value: string | null) {
  const trimmed = value?.trim();

  if (!trimmed) {
    return null;
  }

  return trimmed === "::1" ? "127.0.0.1" : trimmed;
}

function getForwardedIp(request: NextRequest) {
  const candidates = [
    request.headers.get("x-forwarded-for"),
    request.headers.get("x-real-ip"),
    request.headers.get("cf-connecting-ip"),
  ];

  for (const candidate of candidates) {
    if (!candidate) {
      continue;
    }

    const value = candidate.split(",")[0]?.trim();
    const normalized = normalizeIp(value ?? null);

    if (normalized) {
      return normalized;
    }
  }

  return null;
}

export function middleware(request: NextRequest) {
  if (!request.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.next();
  }

  const headers = new Headers(request.headers);
  const cookieClientId = normalizeClientIdentity(request.cookies.get(clientIdentityCookieName)?.value);
  const clientId = cookieClientId ?? createClientIdentity();
  const effectiveIp = getForwardedIp(request) ?? clientId;

  headers.set(clientIdentityHeaderName, clientId);
  headers.set("x-forwarded-for", effectiveIp);
  headers.set("x-real-ip", effectiveIp);

  if (!isSafeMethod(request.method.toUpperCase())) {
    const publicOrigin = getPublicOrigin(request);
    const requestOrigin = parseOrigin(request.headers.get("origin"));
    const expectedOrigin = request.nextUrl.origin;

    if (publicOrigin && requestOrigin && requestOrigin === publicOrigin && requestOrigin !== expectedOrigin) {
      headers.set("origin", expectedOrigin);

      const rewrittenReferer = rewriteReferer(expectedOrigin, request.headers.get("referer"));

      if (rewrittenReferer) {
        headers.set("referer", rewrittenReferer);
      }
    }
  }

  const response = NextResponse.next({
    request: {
      headers,
    },
  });

  if (cookieClientId !== clientId) {
    response.cookies.set({
      name: clientIdentityCookieName,
      value: clientId,
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: clientIdentityMaxAgeSeconds,
    });
  }

  return response;
}

export const config = {
  matcher: ["/api/:path*"],
};