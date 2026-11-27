import { randomBytes } from "crypto";
import { User } from "../models/user.model";
import { sequelize } from "../config/database";
import { PasswordResetToken } from "../models/passwordResetToken.model";
import { hashToken } from "./auth-service";
import { sendPasswordResetEmail } from "./OTPService";
import { BadRequestError } from "../errors/BadRequestError";
import bcrypt from "bcryptjs";
import { BCRYPT_COST } from "./user-service";
import { RefreshToken } from "../models/refreshToken.model";
import { Op } from "sequelize";
import { revokeUserAccessTokens } from "./auth-service";

const FRONTEND_URL = process.env.FRONTEND_URL;
if (!FRONTEND_URL) throw new Error("FRONTEND_URL must be set");

const TOKEN_TTL_MS = 30 * 60 * 1000;

export const requestPasswordReset = async (email: string) => {
  const user = await User.findOne({ where: { email } });
  if (!user) return;

  const token = randomBytes(32).toString("base64url");

  await sequelize.transaction(async (t) => {
    await PasswordResetToken.destroy({
      where: { userId: user.id, usedAt: null },
      transaction: t,
    });
    await PasswordResetToken.create(
      {
        userId: user.id,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + TOKEN_TTL_MS),
      },
      { transaction: t },
    );
  });

  const link = `${FRONTEND_URL.replace(/\/$/, "")}/reset-password?token=${token}`;
  await sendPasswordResetEmail(user.email, link);
};

export const resetPassword = async (token: string, newPassword: string) => {
  const record = await PasswordResetToken.findOne({
    where: { tokenHash: hashToken(token) },
  });

  if (!record || record.usedAt || record.expiresAt < new Date()) {
    throw new BadRequestError("Invalid or expired token");
  }

  const passwordHash = await bcrypt.hash(newPassword, BCRYPT_COST);

  // Bump before the DB transaction: if persistence later fails, invalidating
  // existing sessions is still safe; successful resets revoke access JWTs too.
  await revokeUserAccessTokens(record.userId);

  await sequelize.transaction(async (t) => {
    const [affected] = await PasswordResetToken.update(
      { usedAt: new Date() },
      { where: { id: record.id, usedAt: null }, transaction: t },
    );
    if (affected === 0) throw new BadRequestError("Invalid or expired token");

    await User.update(
      { password: passwordHash },
      { where: { id: record.userId }, transaction: t },
    );

    await RefreshToken.destroy({
      where: { userId: record.userId },
      transaction: t,
    });
    await PasswordResetToken.destroy({
      where: { userId: record.userId, id: { [Op.ne]: record.id } },
      transaction: t,
    });
  });
};
