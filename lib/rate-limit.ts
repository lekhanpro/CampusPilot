/**
 * Fixed-window counter kept in memory. Each server instance counts on its own, so this slows
 * down a single abusive client rather than enforcing an exact global quota.
 */
export function createRateLimiter({ limit, windowMs }: { limit: number; windowMs: number }) {
  const windows = new Map<string, { count: number; resetAt: number }>();

  return function isAllowed(key: string, now = Date.now()) {
    const current = windows.get(key);
    if (!current || current.resetAt <= now) {
      if (windows.size > 5000) {
        for (const [storedKey, value] of windows) if (value.resetAt <= now) windows.delete(storedKey);
      }
      windows.set(key, { count: 1, resetAt: now + windowMs });
      return true;
    }
    current.count += 1;
    return current.count <= limit;
  };
}
