import type { Context, Next } from "hono";
import { TokenError, verifyToken, type VerifiedToken } from "../utils/jwt";
import { createMiddleware } from "hono/factory";
import redisClient from "../config/redis";
import { User } from "../models/user.model";
import type { Organizers } from "../models/organizers.model";

export type AppEnv = {
  Variables: {
    user: VerifiedToken;
    organizer: Organizers;
  };
};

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

const authenticate = async (
  c: Context<AppEnv>,
  token: string,
): Promise<Response | null> => {
  try {
    const payload = verifyToken(token);
    const [revoked, version] = await Promise.all([
      redisClient.get(`auth:revoked:${payload.jti}`),
      redisClient.get(`auth:version:${payload.id}`),
    ]);
    if (revoked || payload.authVersion !== Number(version ?? 0)) {
      return unauthorized(c, "Invalid Token");
    }
    c.set("user", payload);
    return null;
  } catch (err) {
    if (!(err instanceof TokenError)) {
      return c.json({ message: "Authentication service unavailable" }, 503);
    }
    return err instanceof TokenError && err.code === "expired"
      ? unauthorized(c, "Token expired", true)
      : unauthorized(c, "Invalid Token");
  }
};

export const authMiddleware = createMiddleware<AppEnv>(async (c, next) => {
  const token = extractBearerToken(c.req.header("authorization"));
  if (!token) return unauthorized(c, "Unauthorized");

  const rejected = await authenticate(c, token);
  if (rejected) return rejected;

  await next();
});

export const optionalAuth = createMiddleware<AppEnv>(async (c, next) => {
  const token = extractBearerToken(c.req.header("authorization"));

  if (token) {
    try {
      const payload = verifyToken(token);
      const [revoked, version] = await Promise.all([
        redisClient.get(`auth:revoked:${payload.jti}`),
        redisClient.get(`auth:version:${payload.id}`),
      ]);
      if (!revoked && payload.authVersion === Number(version ?? 0)) {
        c.set("user", payload);
      }
    } catch {
      // token tidak valid / kedaluwarsa / "Bearer null": perlakukan sebagai anonim
    }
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

export const requireRole = (role: "user" | "admin" | "organizer") =>
  createMiddleware<AppEnv>(async (c, next) => {
    const authUser = c.get("user");
    const user = await User.findByPk(authUser.id, {
      attributes: ["id", "role"],
    });

    if (!user || user.role !== role) {
      return c.json({ message: "Forbidden" }, 403);
    }

    await next();
  });
