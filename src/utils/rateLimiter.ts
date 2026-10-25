import redisClient from "../config/redis";

const RATE_LIMIT_SCRIPT = `
  local current = redis.call("INCR", KEYS[1])

  if current == 1 then
    redis.call("EXPIRE", KEYS[1], ARGV[1])
  end

  local ttl = redis.call("TTL", KEYS[1])
  return { current, ttl }
`;

export const rateLimit = async (key: string, limit: number, window: number) => {
  const result = (await redisClient.eval(RATE_LIMIT_SCRIPT, {
    keys: [key],
    arguments: [String(window)],
  })) as [number, number];

  const [current, ttl] = result;

  return {
    allowed: current <= limit,
    current,
    remaining: Math.max(limit - current, 0),
    retryAfter: Math.max(ttl, 0),
  };
};
