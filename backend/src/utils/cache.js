import redisClient, { isRedisReady } from "../config/redis.js";

/**
 * Redis-backed TTL cache with bounded in-memory fallback when Redis is unavailable.
 */
class CacheLayer {
  constructor({ maxFallbackEntries = 1000, defaultTtlMs = 30_000 } = {}) {
    this.maxFallbackEntries = maxFallbackEntries;
    this.defaultTtlMs = defaultTtlMs;
    this.fallback = new Map();
  }

  _getFallback(key) {
    const entry = this.fallback.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expiresAt) {
      this.fallback.delete(key);
      return undefined;
    }
    this.fallback.delete(key);
    this.fallback.set(key, entry);
    return entry.value;
  }

  _setFallback(key, value, ttlMs) {
    if (this.fallback.has(key)) {
      this.fallback.delete(key);
    } else if (this.fallback.size >= this.maxFallbackEntries) {
      const oldestKey = this.fallback.keys().next().value;
      if (oldestKey !== undefined) this.fallback.delete(oldestKey);
    }
    this.fallback.set(key, {
      value,
      expiresAt: Date.now() + Math.max(1, ttlMs),
    });
  }

  async get(key) {
    if (isRedisReady()) {
      try {
        const raw = await redisClient.get(key);
        if (raw !== null) return JSON.parse(raw);
        return undefined;
      } catch {
        // Fall through to memory fallback
      }
    }
    return this._getFallback(key);
  }

  async set(key, value, ttlMs = this.defaultTtlMs) {
    const safeTtl = Math.max(1, ttlMs);
    if (isRedisReady()) {
      try {
        await redisClient.set(key, JSON.stringify(value), { PX: safeTtl });
        return;
      } catch {
        // Fall through to memory fallback
      }
    }
    this._setFallback(key, value, safeTtl);
  }

  del(key) {
    this.fallback.delete(key);
    if (isRedisReady()) {
      return redisClient.del(key).catch(() => {});
    }
    return Promise.resolve();
  }

  delByPrefix(prefix) {
    for (const key of this.fallback.keys()) {
      if (key.startsWith(prefix)) {
        this.fallback.delete(key);
      }
    }

    if (!isRedisReady()) {
      return Promise.resolve();
    }

    return (async () => {
      try {
        let cursor = "0";
        do {
          const reply = await redisClient.scan(cursor, {
            MATCH: `${prefix}*`,
            COUNT: 100,
          });
          cursor = String(reply.cursor);
          if (reply.keys.length > 0) {
            await redisClient.del(reply.keys);
          }
        } while (cursor !== "0");
      } catch {
        // Ignore transient Redis scan errors during invalidation
      }
    })();
  }

  async getOrSet(key, ttlMs, fetcher) {
    const cached = await this.get(key);
    if (cached !== undefined) {
      return { value: cached, hit: true };
    }
    const value = await fetcher();
    await this.set(key, value, ttlMs);
    return { value, hit: false };
  }
}

const cache = new CacheLayer();

export default cache;
export { CacheLayer };
