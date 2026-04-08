import { updateRuntimeState } from "./runtime-store";

type RateLimitOptions = {
  bucket: string;
  key: string;
  limit: number;
  windowMs: number;
};

type RateLimitResult = {
  allowed: boolean;
  retryAfterMs: number;
  remaining: number;
};

function nowMs() {
  return Date.now();
}

function buildBucketKey(bucket: string, key: string) {
  return `${bucket}:${key}`;
}

function cleanupExpiredBuckets(rateLimitBuckets: Array<{ bucketKey: string; count: number; resetAt: number }>) {
  const now = nowMs();
  return rateLimitBuckets.filter((bucket) => bucket.resetAt > now);
}

export class RateLimitError extends Error {
  readonly retryAfterMs: number;

  constructor(message: string, retryAfterMs: number) {
    super(message);
    this.name = "RateLimitError";
    this.retryAfterMs = retryAfterMs;
  }
}

export function consumeRateLimit({
  bucket,
  key,
  limit,
  windowMs,
}: RateLimitOptions): RateLimitResult {
  return updateRuntimeState((state) => {
    state.rateLimitBuckets = cleanupExpiredBuckets(state.rateLimitBuckets);

    const bucketKey = buildBucketKey(bucket, key);
    const now = nowMs();
    const current = state.rateLimitBuckets.find((entry) => entry.bucketKey === bucketKey);

    if (!current || current.resetAt <= now) {
      if (current) {
        current.count = 1;
        current.resetAt = now + windowMs;
      } else {
        state.rateLimitBuckets.push({
          bucketKey,
          count: 1,
          resetAt: now + windowMs,
        });
      }

      return {
        allowed: true,
        retryAfterMs: 0,
        remaining: Math.max(0, limit - 1),
      };
    }

    if (current.count >= limit) {
      return {
        allowed: false,
        retryAfterMs: Math.max(0, current.resetAt - now),
        remaining: 0,
      };
    }

    current.count += 1;

    return {
      allowed: true,
      retryAfterMs: 0,
      remaining: Math.max(0, limit - current.count),
    };
  });
}

export function enforceRateLimit(options: RateLimitOptions, message: string) {
  const result = consumeRateLimit(options);

  if (!result.allowed) {
    throw new RateLimitError(message, result.retryAfterMs);
  }

  return result;
}

export function resetRateLimit(bucket: string, key: string) {
  return updateRuntimeState((state) => {
    const bucketKey = buildBucketKey(bucket, key);
    state.rateLimitBuckets = state.rateLimitBuckets.filter((entry) => entry.bucketKey !== bucketKey);
  });
}

export function clearRateLimitsForTests() {
  return updateRuntimeState((state) => {
    state.rateLimitBuckets = [];
  });
}

