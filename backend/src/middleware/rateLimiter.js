import crypto from "crypto";
import redisClient, { isRedisReady } from "../config/redis.js";

const DEFAULT_WINDOW_MS = 60_000;
const DEFAULT_MAX_REQUESTS = 60;

/**
 * Create a sliding-window rate limiter middleware (default: 60 requests per minute).
 * Uses Redis sorted sets when connected, falling back to an in-memory sliding window.
 */
export function createSlidingWindowRateLimiter({
  windowMs = DEFAULT_WINDOW_MS,
  maxRequests = DEFAULT_MAX_REQUESTS,
  keyPrefix = "rl:",
} = {}) {
  const memoryWindows = new Map();

  function getClientKey(req) {
    if (req.user?.id) return `${keyPrefix}user:${req.user.id}`;
    return `${keyPrefix}ip:${req.ip || req.socket?.remoteAddress || "unknown"}`;
  }

  async function checkRedis(key, now, windowStart) {
    const multi = redisClient.multi();
    multi.zRemRangeByScore(key, 0, windowStart);
    multi.zCard(key);
    const [, count] = await multi.exec();
    const currentCount = Number(count ?? 0);

    if (currentCount >= maxRequests) {
      const oldest = await redisClient.zRangeWithScores(key, 0, 0);
      const oldestTs = oldest?.[0]?.score ?? now;
      const retryAfterMs = Math.max(1000, oldestTs + windowMs - now);
      return { allowed: false, remaining: 0, retryAfterMs };
    }

    const member = `${now}:${crypto.randomUUID()}`;
    await redisClient
      .multi()
      .zAdd(key, { score: now, value: member })
      .pExpire(key, windowMs)
      .exec();

    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - currentCount - 1),
      retryAfterMs: windowMs,
    };
  }

  function checkMemory(key, now, windowStart) {
    const timestamps = memoryWindows.get(key) || [];
    const active = timestamps.filter((ts) => ts > windowStart);

    if (active.length >= maxRequests) {
      memoryWindows.set(key, active);
      const retryAfterMs = Math.max(1000, active[0] + windowMs - now);
      return { allowed: false, remaining: 0, retryAfterMs };
    }

    active.push(now);
    memoryWindows.set(key, active);

    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - active.length),
      retryAfterMs: windowMs,
    };
  }

  return async function slidingWindowRateLimiter(req, res, next) {
    const now = Date.now();
    const windowStart = now - windowMs;
    const key = getClientKey(req);

    let result;
    if (isRedisReady()) {
      try {
        result = await checkRedis(key, now, windowStart);
      } catch {
        result = checkMemory(key, now, windowStart);
      }
    } else {
      result = checkMemory(key, now, windowStart);
    }

    const resetSeconds = Math.ceil((now + result.retryAfterMs) / 1000);
    res.set("X-RateLimit-Limit", String(maxRequests));
    res.set("X-RateLimit-Remaining", String(result.remaining));
    res.set("X-RateLimit-Reset", String(resetSeconds));

    if (!result.allowed) {
      res.set("Retry-After", String(Math.ceil(result.retryAfterMs / 1000)));
      return res.status(429).json({
        message: "Too many requests. Please try again later.",
      });
    }

    return next();
  };
}

export default createSlidingWindowRateLimiter();
