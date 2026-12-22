// Slows down bots that post many bookings. Kept in memory, so each server
// instance counts on its own: it stops simple floods, not a large attack.
// The per-email limit in create-booking.ts is counted in the database.

type RateLimiterOptions = { limit: number; windowMs: number; maxKeys?: number };

export function createRateLimiter({ limit, windowMs, maxKeys = 5000 }: RateLimiterOptions) {
  const attempts = new Map<string, number[]>();

  /** Records an attempt. Returns false when the key has used up its limit. */
  return function allow(key: string, now = Date.now()): boolean {
    const recent = (attempts.get(key) ?? []).filter((time) => now - time < windowMs);
    const allowed = recent.length < limit;
    if (allowed) recent.push(now);

    // Re-insert so the least recently used key is always first.
    attempts.delete(key);
    attempts.set(key, recent);
    if (attempts.size > maxKeys) {
      const oldest = attempts.keys().next().value;
      if (oldest !== undefined) attempts.delete(oldest);
    }
    return allowed;
  };
}

/** At most 10 booking attempts per visitor address in 10 minutes. */
export const allowBookingAttempt = createRateLimiter({ limit: 10, windowMs: 10 * 60 * 1000 });

/** At most this many active bookings made with one email in 24 hours. */
export const MAX_BOOKINGS_PER_EMAIL_PER_DAY = 5;
