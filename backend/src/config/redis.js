import { createClient } from "redis";

const REDIS_URL = process.env.REDIS_URL || "redis://127.0.0.1:6380";

const redisClient = createClient({
  url: REDIS_URL,
  socket: {
    reconnectStrategy(retries) {
      if (retries > 5) return false;
      return Math.min(retries * 200, 2000);
    },
  },
});

let isReady = false;

redisClient.on("ready", () => {
  isReady = true;
  console.log("Connected to Redis");
});

redisClient.on("end", () => {
  isReady = false;
});

redisClient.on("error", (err) => {
  isReady = false;
  if (err?.code !== "ECONNREFUSED") {
    console.error("Redis error:", err.message);
  }
});

export async function initRedis() {
  if (redisClient.isOpen) return isReady;
  try {
    await redisClient.connect();
    return true;
  } catch {
    console.warn("Redis unavailable; using in-memory fallback for cache and rate limiter.");
    return false;
  }
}

export function isRedisReady() {
  return isReady && redisClient.isOpen;
}

export default redisClient;
