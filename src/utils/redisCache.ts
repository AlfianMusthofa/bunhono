import redisClient from "../config/redis";

export const getCache = async <T>(key: string): Promise<T | null> => {
  const data = await redisClient.get(key);
  if (!data) return null;
  return JSON.parse(data);
};

export const setCache = async (key: string, data: unknown, ttl = 60) => {
  await redisClient.set(key, JSON.stringify(data), {
    EX: ttl,
  });
};
