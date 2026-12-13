export interface RateLimitResult {
  ok: boolean;
  retryAfterSeconds: number;
}

interface Bucket {
  count: number;
  resetAt: number;
}

const STORE_KEY = Symbol.for("returns.rateLimitStore");
type StoreHolder = { [STORE_KEY]?: Map<string, Bucket> };

function store(): Map<string, Bucket> {
  const g = globalThis as StoreHolder;
  return (g[STORE_KEY] ??= new Map());
}

/**
 * Fixed-window limiter, in memory. Fine for one instance; behind several instances use a shared
 * store (Redis, a database table). Documented as a known gap in the README.
 */
export function checkRateLimit(
  key: string,
  limit: { max: number; windowMs: number },
  now: number = Date.now(),
): RateLimitResult {
  const s = store();
  if (s.size > 5000) for (const [k, b] of s) if (b.resetAt <= now) s.delete(k);
  let bucket = s.get(key);
  if (!bucket || bucket.resetAt <= now) {
    bucket = { count: 0, resetAt: now + limit.windowMs };
    s.set(key, bucket);
  }
  bucket.count += 1;
  if (bucket.count > limit.max) {
    return { ok: false, retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)) };
  }
  return { ok: true, retryAfterSeconds: 0 };
}

export function resetRateLimits(): void {
  store().clear();
}
