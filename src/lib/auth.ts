import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import type { NextRequest, NextResponse } from "next/server";
import { getUserById, type PublicUser } from "./store";

const sessionCookieName = "knightline_session";
const sessionSecret = process.env.AUTH_SECRET || "knightline-local-dev-secret";

type SessionPayload = {
  userId: string;
  nickname: string;
  issuedAt: string;
};

function toBase64Url(value: string) {
  return Buffer.from(value, "utf8").toString("base64url");
}

function fromBase64Url(value: string) {
  return Buffer.from(value, "base64url").toString("utf8");
}

function signValue(value: string) {
  return createHmac("sha256", sessionSecret).update(value).digest("base64url");
}

function createSessionToken(user: PublicUser) {
  const payload: SessionPayload = {
    userId: user.id,
    nickname: user.nickname,
    issuedAt: new Date().toISOString(),
  };
  const encodedPayload = toBase64Url(JSON.stringify(payload));
  const signature = signValue(encodedPayload);
  return `${encodedPayload}.${signature}`;
}

function readSessionPayload(token?: string | null) {
  if (!token) {
    return null;
  }

  const [encodedPayload, signature] = token.split(".");

  if (!encodedPayload || !signature) {
    return null;
  }

  const expectedSignature = signValue(encodedPayload);
  const providedSignature = Buffer.from(signature);
  const validSignature = Buffer.from(expectedSignature);

  if (
    providedSignature.length !== validSignature.length ||
    !timingSafeEqual(providedSignature, validSignature)
  ) {
    return null;
  }

  try {
    return JSON.parse(fromBase64Url(encodedPayload)) as SessionPayload;
  } catch {
    return null;
  }
}

export function applySession(response: NextResponse, user: PublicUser) {
  response.cookies.set({
    name: sessionCookieName,
    value: createSessionToken(user),
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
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

export async function getSessionUser() {
  const cookieStore = await cookies();
  const token = cookieStore.get(sessionCookieName)?.value;
  const payload = readSessionPayload(token);

  if (!payload) {
    return null;
  }

  return getUserById(payload.userId);
}

export function getSessionUserFromRequest(request: NextRequest) {
  const token = request.cookies.get(sessionCookieName)?.value;
  const payload = readSessionPayload(token);

  if (!payload) {
    return null;
  }

  return getUserById(payload.userId);
}
