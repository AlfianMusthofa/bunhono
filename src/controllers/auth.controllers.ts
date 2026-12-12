import type { Context } from "hono";
import bcrypt from "bcryptjs";
import { User } from "../models/user.model";
import { Organizers } from "../models/organizers.model";
import {
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
  sendOtpSchema,
  verifyOtpSchema,
} from "../validators/auth.validator";
import { verifyRefreshToken } from "../utils/jwt";
import { RefreshToken } from "../models/refreshToken.model";
import { generateOTP, sendOTP } from "../service/OTPService";
import { hashOTP } from "../service/otp-hash";
import { withOtpEmailLock } from "../service/otp-lock";
import { OtpCodes } from "../models/otp_codes";
import { RegisterUserServive } from "../service/user-service";
import {
  createAuthSession,
  hashToken,
  revokeCurrentAccessToken,
  revokeSessionAccessToken,
} from "../service/auth-service";
import { verifyToken } from "../utils/jwt";
import { rateLimit } from "../utils/rateLimiter";
import { sequelize } from "../config/database";
import { Op } from "sequelize";
import {
  requestPasswordReset,
  resetPassword as resetPasswordService,
} from "../service/password-reset-service";
import { OrganizerService } from "../service/organizer-service";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { ApiError } from "../errors/ApiError";

const DUMMY_HASH = bcrypt.hashSync("dummy-password", 10);

export const publicUser = (u: User) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  image: u.image,
  role: u.role,
  organizerProfile: u.organizerProfile
    ? {
        id: u.organizerProfile.id,
        name: u.organizerProfile.name,
        slug: u.organizerProfile.slug,
        status: u.organizerProfile.status,
      }
    : null,
});

export class AuthController {
  static async login(c: Context) {
    return AuthController.authenticate(c);
  }

  static async adminLogin(c: Context) {
    return AuthController.authenticate(c, "admin");
  }

  static async organizerLogin(c: Context) {
    return AuthController.authenticate(c, "organizer");
  }

  private static async authenticate(
    c: Context,
    requiredRole?: "admin" | "organizer",
  ) {
    const parsed = loginSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ message: "Invalid input" }, 400);
    const { email, password } = parsed.data;

    const accountLimit = await rateLimit(
      `rate-limit:login-account:${email}`,
      10,
      900,
    );
    if (!accountLimit.allowed) {
      return c.json({ message: "Too many requests. Try again later." }, 429);
    }

    const user = await User.findOne({
      where: { email },
      include: [
        {
          model: Organizers,
          as: "organizerProfile",
          attributes: ["id", "name", "slug", "status"],
        },
      ],
    });

    const match = await bcrypt.compare(password, user?.password ?? DUMMY_HASH);

    if (!user || !match || (requiredRole && user.role !== requiredRole)) {
      return c.json({ message: "Email or password is incorrect" }, 401);
    }

    let hasOrganizerProfile = false;

    if (user.role === "organizer") {
      hasOrganizerProfile = !!user.organizerProfile;
    }

    const session = await createAuthSession(user);
    return c.json({
      message: "Login Success",
      user: publicUser(user),
      hasOrganizerProfile,
      ...session,
    });
  }

  static async logout(c: Context) {
    const body = await c.req.json().catch(() => null);
    const refreshToken = body?.refreshToken;

    if (typeof refreshToken === "string" && refreshToken) {
      const removed = await RefreshToken.destroy({
        where: { tokenHash: hashToken(refreshToken) },
      });
      if (removed > 0) await revokeSessionAccessToken(refreshToken);
    }
    const authorization = c.req.header("authorization") ?? "";
    const accessToken = authorization.match(/^Bearer\s+(\S+)$/i)?.[1];
    if (accessToken) {
      try {
        const payload = verifyToken(accessToken);
        await revokeCurrentAccessToken(payload.jti, payload.exp);
      } catch {
        // Logout remains successful if the supplied access token is already invalid.
      }
    }
    return c.json({ message: "Logout success" });
  }

  static async refresh(c: Context) {
    const body = await c.req.json().catch(() => null);
    const refreshToken = body?.refreshToken;
    if (typeof refreshToken !== "string" || !refreshToken) {
      return c.json({ message: "Refresh token required" }, 401);
    }

    let payload;
    try {
      payload = verifyRefreshToken(refreshToken);
    } catch {
      return c.json({ message: "Invalid refresh token" }, 401);
    }

    const session = await sequelize.transaction(async (transaction) => {
      const consumed = await RefreshToken.destroy({
        where: { userId: payload.id, tokenHash: hashToken(refreshToken) },
        transaction,
      });
      if (consumed === 0) return null;

      const user = await User.findByPk(payload.id, { transaction });
      if (!user) return null;

      return createAuthSession(user, transaction);
    });
    if (!session) {
      return c.json({ message: "Invalid refresh token" }, 401);
    }
    await revokeSessionAccessToken(refreshToken);
    return c.json(session);
  }

  static async me(c: Context) {
    const authUser = c.get("user") as { id: number };

    if (!authUser?.id) {
      return c.json({ message: "Unauthorized" }, 401);
    }

    const user = await User.findByPk(authUser.id, {
      attributes: ["id", "name", "email", "image", "role"],
      include: [
        {
          model: Organizers,
          as: "organizerProfile",
          attributes: ["id", "name", "slug", "status"],
        },
      ],
    });

    if (!user) {
      return c.json({ message: "User not found" }, 404);
    }

    return c.json(publicUser(user));
  }

  static async sendOTPReg(c: Context) {
    try {
      const parsed = sendOtpSchema.safeParse(
        await c.req.json().catch(() => null),
      );
      if (!parsed.success) {
        return c.json({ success: false, message: "Invalid email" }, 400);
      }
      const { email } = parsed.data;
      const accountLimit = await rateLimit(
        `rate-limit:otp-send-email:${email}`,
        3,
        300,
      );
      if (!accountLimit.allowed) {
        return c.json(
          { success: false, message: "Too many requests. Try again later." },
          429,
        );
      }
      const response = await withOtpEmailLock(email, async () => {
        const existingEmail = await User.findOne({ where: { email } });

        if (existingEmail) {
          return c.json({
            success: true,
            message:
              "Jika email dapat digunakan, instruksi selanjutnya akan dikirim.",
          });
        }

        const otp = generateOTP();
        await OtpCodes.destroy({
          where: {
            email,
            isUsed: false,
          },
        });

        await OtpCodes.create({
          email,
          code: hashOTP(email, otp),
          expiresAt: new Date(Date.now() + 5 * 60 * 1000),
        });

        await sendOTP(email, otp);

        return c.json({
          success: true,
          message:
            "Jika email dapat digunakan, instruksi selanjutnya akan dikirim.",
        });
      });

      if (!response) {
        return c.json(
          { success: false, message: "OTP request is already in progress." },
          429,
        );
      }
      return response;
    } catch (error) {
      console.error("[send-otp] failed", error);
      return c.json(
        {
          success: false,
          message: "OTP failed",
        },
        500,
      );
    }
  }

  static async verifyOTP(c: Context) {
    try {
      const parsed = verifyOtpSchema.safeParse(
        await c.req.json().catch(() => null),
      );
      if (!parsed.success) {
        return c.json({ success: false, message: "Invalid input" }, 400);
      }

      const { accountType, name, phone, email, password, otp } = parsed.data;
      const otpHash = hashOTP(email, otp);

      const accountLimit = await rateLimit(
        `rate-limit:otp-verify-email:${email}`,
        5,
        300,
      );
      if (!accountLimit.allowed) {
        return c.json(
          { success: false, message: "Too many attempts. Try again later." },
          429,
        );
      }

      const otpData = await OtpCodes.findOne({
        where: {
          email,
          code: otpHash,
          isUsed: false,
        },
        order: [["createdAt", "DESC"]],
      });

      if (!otpData) {
        return c.json({ success: false, message: "OTP is not valid!" }, 400);
      }

      if (otpData.expiresAt < new Date()) {
        return c.json({ success: false, message: "OTP is not valid!" }, 400);
      }

      const result = await sequelize.transaction(async (transaction) => {
        const [claimed] = await OtpCodes.update(
          { isUsed: true },
          {
            where: {
              id: otpData.id,
              email,
              code: otpHash,
              isUsed: false,
              expiresAt: { [Op.gt]: new Date() },
            },
            transaction,
          },
        );
        if (claimed !== 1) return null;

        if (accountType === "organizer") {
          const user = await RegisterUserServive(
            name,
            email,
            password,
            transaction,
            "organizer",
          );
          const organizer = await OrganizerService.createProfile(
            { ownerUserId: user.id, name, email, phone: phone! },
            transaction,
          );
          return { user, organizer };
        }

        const user = await RegisterUserServive(
          name,
          email,
          password,
          transaction,
        );
        return { user, organizer: null };
      });

      if (!result) {
        return c.json({ success: false, message: "OTP is not valid!" }, 400);
      }

      const { user, organizer } = result;
      const { accessToken, refreshToken } = await createAuthSession(user);

      return c.json({
        message: "Register Success",
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          image: user.image,
          role: user.role,
          ...(organizer && {
            organizerProfile: {
              id: organizer.id,
              name: organizer.name,
              slug: organizer.slug,
              status: organizer.status,
            },
          }),
        },
        hasOrganizerProfile: !!organizer,
        accessToken,
        refreshToken,
      });
    } catch (error: any) {
      if (error instanceof ApiError && error.status < 500) {
        return c.json(
          { success: false, message: error.message },
          error.status as ContentfulStatusCode,
        );
      }
      console.error(error);
      return c.json({ success: false, message: "Something wrong!" }, 500);
    }
  }

  static async forgotPassword(c: Context) {
    const parsed = forgotPasswordSchema.safeParse(
      await c.req.json().catch(() => null),
    );
    if (!parsed.success) return c.json({ message: "Invalid email" }, 400);
    const { email } = parsed.data;

    const rl = await rateLimit(`rate-limit:forgot-password:${email}`, 3, 3600);
    if (!rl.allowed) {
      return c.json({ message: "Too many requests. Try again later." }, 429);
    }

    requestPasswordReset(email).catch((err) =>
      console.error("[forgot-password] failed", err),
    );

    return c.json({
      message:
        "Jika email terdaftar, tautan untuk mengatur ulang password telah dikirim.",
    });
  }

  static async resetPassword(c: Context) {
    const parsed = resetPasswordSchema.safeParse(
      await c.req.json().catch(() => null),
    );
    if (!parsed.success) return c.json({ message: "Invalid input" }, 400);

    await resetPasswordService(parsed.data.token, parsed.data.password);

    return c.json({ message: "Password berhasil diubah. Silakan login." });
  }
}
