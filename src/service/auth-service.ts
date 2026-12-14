import { createHash } from "node:crypto";
import { RefreshToken } from "../models/refreshToken.model";
import type { User } from "../models/user.model";
import {
  signRefreshToken,
  signToken,
  verifyRefreshToken,
  verifyToken,
} from "../utils/jwt";
import redisClient from "../config/redis";
import type { Transaction } from "sequelize";

export const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");

export const createAuthSession = async (
  user: Pick<User, "id" | "email">,
  transaction?: Transaction,
) => {
  const versionKey = `auth:version:${user.id}`;
  const authVersion = Number((await redisClient.get(versionKey)) ?? 0);
  const payload = { id: user.id, email: user.email, authVersion };

  const accessToken = signToken(payload);
  const refreshToken = signRefreshToken(payload);

  const { exp } = verifyRefreshToken(refreshToken);

  const refreshRecord = {
    userId: user.id,
    tokenHash: hashToken(refreshToken),
    expiresAt: new Date(exp * 1000),
  };
  if (transaction) {
    await RefreshToken.create(refreshRecord, { transaction });
  } else {
    await RefreshToken.create(refreshRecord);
  }

  try {
    const accessPayload = verifyToken(accessToken);
    const refreshTtl = Math.max(exp - Math.floor(Date.now() / 1000), 1);
    await redisClient.set(
      `auth:session:${hashToken(refreshToken)}`,
      `${accessPayload.jti}:${accessPayload.exp}`,
      { EX: refreshTtl },
    );
  } catch (error) {
    if (!transaction) {
      await RefreshToken.destroy({
        where: { tokenHash: hashToken(refreshToken) },
      });
    }
    throw error;
  }

  return { accessToken, refreshToken };
};

const REVOKE_BUFFER_SECONDS = 5;

export const revokeCurrentAccessToken = async (
  jti: string,
  expiresAt: number,
) => {
  const ttl = Math.ceil(expiresAt - Date.now() / 1000) + REVOKE_BUFFER_SECONDS;
  if (ttl <= 0) return;

  await redisClient.set(`auth:revoked:${jti}`, "1", { EX: ttl });
};

export const revokeSessionAccessToken = async (refreshToken: string) => {
  const key = `auth:session:${hashToken(refreshToken)}`;
  const session = await redisClient.get(key);
  if (!session) return;

  const separator = session.lastIndexOf(":");
  const jti = session.slice(0, separator);
  const expiresAt = Number(session.slice(separator + 1));

  if (separator >= 1 && Number.isFinite(expiresAt)) {
    await revokeCurrentAccessToken(jti, expiresAt);
  }

  await redisClient.del(key);
};

export const revokeUserAccessTokens = async (userId: number) => {
  await redisClient.incr(`auth:version:${userId}`);
};

export const revokeAllUserSessions = async (
  userId: number,
  transaction?: Transaction,
) => {
  await RefreshToken.destroy({ where: { userId }, transaction });
  await revokeUserAccessTokens(userId);
};
