import type { NextRequest } from "next/server";

function normalizeIp(value: string) {
  const trimmed = value.trim();

  if (!trimmed) {
    return "127.0.0.1";
  }

  return trimmed === "::1" ? "127.0.0.1" : trimmed;
}

export function getRequestIp(request: NextRequest) {
  const trustProxyHeaders = process.env.TRUST_PROXY_HEADERS === "true";

  if (trustProxyHeaders) {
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

      if (value) {
        return normalizeIp(value);
      }
    }
  }

  return "127.0.0.1";
}