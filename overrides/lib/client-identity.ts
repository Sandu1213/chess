export const clientIdentityCookieName = "knightline_client_id";
export const clientIdentityHeaderName = "x-knightline-client-id";

const clientIdentityPattern = /^[A-Za-z0-9-]{16,128}$/;

export function normalizeClientIdentity(value: string | null | undefined) {
  const trimmed = value?.trim();

  if (!trimmed || !clientIdentityPattern.test(trimmed)) {
    return null;
  }

  return trimmed;
}

export function createClientIdentity() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(16).slice(2)}${Math.random().toString(16).slice(2)}`;
}