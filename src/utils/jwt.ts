import "dotenv/config";
import * as jwt from "jsonwebtoken";
import type { JwtPayload, SignOptions } from "jsonwebtoken";
import { randomUUID } from "node:crypto";
import { z } from "zod";

// ===== ENV (divalidasi sekali saat start) =====
const env = z
  .object({
    JWT_SECRET: z.string().min(32, "JWT_SECRET minimal 32 karakter"),
    JWT_REFRESH_SECRET: z
      .string()
      .min(32, "JWT_REFRESH_SECRET minimal 32 karakter"),
    JWT_EXPIRES_IN: z
      .string()
      .regex(/^\d+[smhd]$/)
      .default("15m"),
    JWT_REFRESH_EXPIRES_IN: z
      .string()
      .regex(/^\d+[smhd]$/)
      .default("7d"),
    JWT_ISSUER: z.string().default("my-api"),
    JWT_AUDIENCE: z.string().default("my-app"),
  })
  .refine((e) => e.JWT_SECRET !== e.JWT_REFRESH_SECRET, {
    message: "JWT_SECRET dan JWT_REFRESH_SECRET harus berbeda",
  })
  .parse(process.env);

const ALGORITHM = "HS256" as const;

// ===== TYPES =====
export interface JwtUserPayload {
  id: number;
  email?: string; // opsional, dipertahankan agar kode lama tidak rusak
  authVersion?: number;
}

type TokenType = "access" | "refresh";

export type VerifiedToken = {
  id: number;
  email?: string;
  jti: string;
  exp: number;
  authVersion: number;
};

const payloadSchema = z.object({
  sub: z.string().regex(/^\d+$/),
  typ: z.enum(["access", "refresh"]),
  jti: z.string().min(1),
  ver: z.number().int().nonnegative().default(0),
  email: z.string().optional(),
});

// ===== SIGN =====
const sign = (
  user: JwtUserPayload,
  typ: TokenType,
  secret: string,
  expiresIn: string,
) => {
  const claims: Record<string, unknown> = { typ };
  if (user.email) claims.email = user.email;
  claims.ver = user.authVersion ?? 0;

  return jwt.sign(claims, secret, {
    algorithm: ALGORITHM,
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
    subject: String(user.id),
    jwtid: randomUUID(),
    expiresIn: expiresIn as SignOptions["expiresIn"],
  });
};

export const signToken = (user: JwtUserPayload) =>
  sign(user, "access", env.JWT_SECRET, env.JWT_EXPIRES_IN);

export const signRefreshToken = (user: JwtUserPayload) =>
  sign(user, "refresh", env.JWT_REFRESH_SECRET, env.JWT_REFRESH_EXPIRES_IN);

// ===== VERIFY =====
export class TokenError extends Error {
  constructor(public code: "expired" | "invalid") {
    super(code === "expired" ? "Token expired" : "Invalid token");
    this.name = "TokenError";
  }
}

const verify = (
  token: string,
  secret: string,
  expected: TokenType,
): VerifiedToken => {
  try {
    const decoded = jwt.verify(token, secret, {
      algorithms: [ALGORITHM],
      issuer: env.JWT_ISSUER,
      audience: env.JWT_AUDIENCE,
    });

    if (typeof decoded === "string") throw new TokenError("invalid");

    const p = payloadSchema.parse(decoded);
    const { exp } = decoded as JwtPayload;

    if (p.typ !== expected || typeof exp !== "number") {
      throw new TokenError("invalid");
    }

    return {
      id: Number(p.sub),
      email: p.email,
      jti: p.jti,
      exp,
      authVersion: p.ver,
    };
  } catch (err) {
    if (err instanceof TokenError) throw err;
    if (err instanceof jwt.TokenExpiredError) throw new TokenError("expired");
    throw new TokenError("invalid");
  }
};

export const verifyToken = (token: string) =>
  verify(token, env.JWT_SECRET, "access");

export const verifyRefreshToken = (token: string) =>
  verify(token, env.JWT_REFRESH_SECRET, "refresh");
