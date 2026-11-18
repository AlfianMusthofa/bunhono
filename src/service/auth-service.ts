import { createHash } from "node:crypto";
import { RefreshToken } from "../models/refreshToken.model";
import type { User } from "../models/user.model";
import { signRefreshToken, signToken, verifyRefreshToken } from "../utils/jwt";

export const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");

export const createAuthSession = async (user: Pick<User, "id" | "email">) => {
  const payload = { id: user.id, email: user.email };

  const accessToken = signToken(payload);
  const refreshToken = signRefreshToken(payload);

  const { exp } = verifyRefreshToken(refreshToken);

  await RefreshToken.create({
    userId: user.id,
    tokenHash: hashToken(refreshToken),
    expiresAt: new Date(exp * 1000),
  });

  return { accessToken, refreshToken };
};
