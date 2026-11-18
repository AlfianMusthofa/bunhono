import type { Context, Next } from "hono";
import { TokenError, verifyToken, type VerifiedToken } from "../utils/jwt";
import { createMiddleware } from "hono/factory";

export type AppEnv = { Variables: { user: VerifiedToken } };

const extractBearerToken = (header?: string): string | null => {
  if (!header) return null;
  const parts = header.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0].toLowerCase() !== "bearer") return null;
  return parts[1];
};

const unauthorized = (c: Context, message: string, expired = false) => {
  c.header(
    "WWW-Authenticate",
    expired
      ? 'Bearer error="invalid_token", error_description="expired"'
      : "Bearer",
  );
  return c.json({ message }, 401);
};

const authenticate = (c: Context<AppEnv>, token: string): Response | null => {
  try {
    c.set("user", verifyToken(token));
    return null;
  } catch (err) {
    return err instanceof TokenError && err.code === "expired"
      ? unauthorized(c, "Token expired", true)
      : unauthorized(c, "Invalid Token");
  }
};

export const authMiddleware = createMiddleware<AppEnv>(async (c, next) => {
  const token = extractBearerToken(c.req.header("authorization"));
  if (!token) return unauthorized(c, "Unauthorized");

  const rejected = authenticate(c, token);
  if (rejected) return rejected;

  await next();
});

export const optionalAuth = createMiddleware<AppEnv>(async (c, next) => {
  const header = c.req.header("authorization");

  if (header) {
    const token = extractBearerToken(header);
    if (!token) return unauthorized(c, "Unauthorized");

    const rejected = authenticate(c, token);
    if (rejected) return rejected;
  }

  await next();
});

export const requireSelf = (param = "id") =>
  createMiddleware<AppEnv>(async (c, next) => {
    if (Number(c.req.param(param)) !== c.get("user").id) {
      return c.json({ message: "Forbidden" }, 403);
    }
    await next();
  });
