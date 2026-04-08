import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import type { NextRequest, NextResponse } from "next/server";
import { createSessionForUser, getUserBySessionId, revokeSession, type PublicUser } from "./store";

export const sessionCookieName = "knightline_session";
const sessionCookieMaxAgeSeconds = 60 * 60 * 24 * 30;

function getSessionSecret() {
  const secret = process.env.AUTH_SECRET?.trim();

  if (secret) {
    return secret;
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET must be configured in production.");
  }

  return "knightline-local-dev-secret";
}

function signValue(value: string) {
  return createHmac("sha256", getSessionSecret()).update(value).digest("base64url");
}

function createSessionToken(sessionId: string) {
  return `${sessionId}.${signValue(sessionId)}`;
}

function readSignedSessionId(token?: string | null) {
  if (!token) {
    return null;
  }

  const [sessionId, signature] = token.split(".");

  if (!sessionId || !signature) {
    return null;
  }

  const expectedSignature = signValue(sessionId);
  const providedSignature = Buffer.from(signature, "utf8");
  const validSignature = Buffer.from(expectedSignature, "utf8");

  if (
    providedSignature.length !== validSignature.length ||
    !timingSafeEqual(providedSignature, validSignature)
  ) {
    return null;
  }

  return sessionId;
}

export function applySession(response: NextResponse, user: PublicUser) {
  const session = createSessionForUser(user.id);

  response.cookies.set({
    name: sessionCookieName,
    value: createSessionToken(session.id),
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: sessionCookieMaxAgeSeconds,
  });
}

export function clearSession(response: NextResponse) {
  response.cookies.set({
    name: sessionCookieName,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export function getSessionIdFromRequest(request: NextRequest) {
  const token = request.cookies.get(sessionCookieName)?.value;
  return readSignedSessionId(token);
}

export async function getSessionUser() {
  const cookieStore = await cookies();
  const token = cookieStore.get(sessionCookieName)?.value;
  const sessionId = readSignedSessionId(token);

  if (!sessionId) {
    return null;
  }

  return getUserBySessionId(sessionId);
}

export function getSessionUserFromRequest(request: NextRequest) {
  const sessionId = getSessionIdFromRequest(request);

  if (!sessionId) {
    return null;
  }

  return getUserBySessionId(sessionId);
}

export function revokeSessionFromRequest(request: NextRequest) {
  const sessionId = getSessionIdFromRequest(request);

  if (!sessionId) {
    return false;
  }

  return revokeSession(sessionId);
}

