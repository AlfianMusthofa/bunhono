import type { Context, Next } from "hono";
import { rateLimit } from "../utils/rateLimiter";

export const rateLimitMiddleware = (
  name: string,
  limit: number,
  window: number,
  getIdentifier?: (c: Context) => string | undefined,
) => {
  return async (c: Context, next: Next) => {
    const rawIp =
      c.req.header("x-forwarded-for")?.split(",")[0].trim() ||
      c.req.header("x-real-ip") ||
      "unknown";

    const identifier = getIdentifier?.(c) || rawIp;
    const key = `rate-limit:${name}:${identifier}`;

    const ipResult = await rateLimit(key, limit, window);

    c.header("X-RateLimit-Limit", String(limit));
    c.header("X-RateLimit-Remaining", String(ipResult.remaining));

    if (!ipResult.allowed) {
      c.header("Retry-After", String(ipResult.retryAfter || window));

      return c.json(
        {
          message: "Too many requests. Please try again later.",
        },
        429,
      );
    }

    await next();
  };
};
