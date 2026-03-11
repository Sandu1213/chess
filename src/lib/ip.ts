import type { NextRequest } from "next/server";

export function getRequestIp(request: NextRequest) {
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
      return value;
    }
  }

  return "127.0.0.1";
}
