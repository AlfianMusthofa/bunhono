import { createClient } from "redis";

const redisClient = createClient({
  url: process.env.REDIS_URL ?? "redis://localhost:6379",
  disableOfflineQueue: true, // gagal cepat saat Redis mati, jangan menumpuk
  socket: {
    connectTimeout: 5000,
    reconnectStrategy: (retries) => Math.min(retries * 200, 5000),
  },
});

redisClient.on("error", (err) => {
  console.error("Redis error:", err);
});

export const connectRedis = async () => {
  if (!redisClient.isOpen) {
    try {
      await redisClient.connect();
      console.log("Redis connected");
    } catch (err) {
      console.error(
        "Failed to connect to Redis. Check that Redis is running and REDIS_URL is correct.",
        err,
      );
      throw err;
    }
  }
};

export const deleteCache = async (key: string) => {
  await redisClient.del(key);
};

export const deleteCacheByPattern = async (pattern: string) => {
  let cursor = "0";

  do {
    const result = await redisClient.scan(cursor, {
      MATCH: pattern,
      COUNT: 100,
    });
    cursor = result.cursor;

    if (result.keys.length > 0) {
      await redisClient.del(result.keys);
    }
  } while (cursor !== "0");
};

export default redisClient;
