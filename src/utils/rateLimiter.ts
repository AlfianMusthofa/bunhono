// import redisClient from "../config/redis";

// const RATE_LIMIT_SCRIPT = `
//   local current = redis.call("INCR", KEYS[1])

//   if current == 1 then
//     redis.call("EXPIRE", KEYS[1], ARGV[1])
//   end

//   local ttl = redis.call("TTL", KEYS[1])
//   return { current, ttl }
// `;

// export const rateLimit = async (key: string, limit: number, window: number) => {
//   const result = (await redisClient.eval(RATE_LIMIT_SCRIPT, {
//     keys: [key],
//     arguments: [String(window)],
//   })) as [number, number];

//   const [current, ttl] = result;

//   return {
//     allowed: current <= limit,
//     current,
//     remaining: Math.max(limit - current, 0),
//     retryAfter: Math.max(ttl, 0),
//   };
// };

import redisClient from "../config/redis";

const RATE_LIMIT_SCRIPT = `
  local current = redis.call("INCR", KEYS[1])
  local ttl = redis.call("TTL", KEYS[1])

  if current == 1 or ttl < 0 then
    redis.call("EXPIRE", KEYS[1], ARGV[1])
    ttl = tonumber(ARGV[1])
  end

  return { current, ttl }
`;

export type RateLimitResult = {
  allowed: boolean;
  current: number;
  remaining: number;
  retryAfter: number;
  resetAt: number;
};

export const rateLimit = async (
  key: string,
  limit: number,
  windowSec: number,
): Promise<RateLimitResult> => {
  if (!Number.isInteger(limit) || limit < 1) {
    throw new Error(`rateLimit: invalid limit (${limit})`);
  }
  if (!Number.isInteger(windowSec) || windowSec < 1) {
    throw new Error(`rateLimit: invalid window (${windowSec})`);
  }

  const result = await redisClient.eval(RATE_LIMIT_SCRIPT, {
    keys: [key],
    arguments: [String(windowSec)],
  });

  if (!Array.isArray(result) || result.length !== 2) {
    throw new Error("rateLimit: unexpected Redis response");
  }

  const current = Number(result[0]);
  const ttl = Math.max(Number(result[1]), 1);

  return {
    allowed: current <= limit,
    current,
    remaining: Math.max(limit - current, 0),
    retryAfter: ttl,
    resetAt: Math.ceil(Date.now() / 1000) + ttl,
  };
};
