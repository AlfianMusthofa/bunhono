import type { Context, Next } from "hono";
import { getConnInfo } from "hono/bun";
import { rateLimit } from "../utils/rateLimiter";

const TRUSTED_PROXY_HOPS = Number(process.env.TRUSTED_PROXY_HOPS ?? 0);

const getClientIp = (c: Context): string => {
  if (TRUSTED_PROXY_HOPS > 0) {
    const parts = (c.req.header("x-forwarded-for") ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const ip = parts[parts.length - TRUSTED_PROXY_HOPS];
    if (ip) return ip;
  }

  try {
    return getConnInfo(c).remote.address ?? "unknown";
  } catch {
    return "unknown";
  }
};

type Options = { failOpen?: boolean };

export const rateLimitMiddleware = (
  name: string,
  limit: number,
  window: number,
  getIdentifier?: (c: Context) => string | undefined,
  options: Options = {},
) => {
  if (!Number.isInteger(limit) || limit < 1) {
    throw new Error(`rateLimitMiddleware(${name}): invalid limit ${limit}`);
  }
  if (!Number.isInteger(window) || window < 1) {
    throw new Error(`rateLimitMiddleware(${name}): invalid window ${window}`);
  }

  return async (c: Context, next: Next) => {
    const custom = getIdentifier?.(c)?.trim().toLowerCase().slice(0, 128);
    const identifier = custom || getClientIp(c);
    const key = `rate-limit:${name}:${identifier}`;

    let result;
    try {
      result = await rateLimit(key, limit, window);
    } catch (err) {
      console.error(`[rate-limit:${name}] store error`, err);
      if (options.failOpen) return next();
      return c.json({ message: "Service temporarily unavailable" }, 503);
    }

    const retryAfter = Math.max(result.retryAfter ?? window, 1);

    c.header("X-RateLimit-Limit", String(limit));
    c.header("X-RateLimit-Remaining", String(Math.max(result.remaining, 0)));
    c.header(
      "X-RateLimit-Reset",
      String(Math.ceil(Date.now() / 1000) + retryAfter),
    );

    if (!result.allowed) {
      c.header("Retry-After", String(retryAfter));
      return c.json(
        { message: "Too many requests. Please try again later." },
        429,
      );
    }

    await next();
  };
};
