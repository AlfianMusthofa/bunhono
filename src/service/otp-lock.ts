import { createHash, randomUUID } from "node:crypto";
import redisClient from "../config/redis";

const RELEASE_OTP_LOCK_SCRIPT = `
  if redis.call("GET", KEYS[1]) == ARGV[1] then
    return redis.call("DEL", KEYS[1])
  end
  return 0
`;

export const withOtpEmailLock = async <T>(
  email: string,
  callback: () => Promise<T>,
): Promise<T | null> => {
  const normalizedEmail = email.trim().toLowerCase();
  const emailKey = createHash("sha256").update(normalizedEmail).digest("hex");
  const lockKey = `auth:otp-send-lock:${emailKey}`;
  const lockToken = randomUUID();
  const acquired = await redisClient.set(lockKey, lockToken, {
    NX: true,
    EX: 60,
  });

  if (acquired !== "OK") return null;

  try {
    return await callback();
  } finally {
    await redisClient.eval(RELEASE_OTP_LOCK_SCRIPT, {
      keys: [lockKey],
      arguments: [lockToken],
    });
  }
};
