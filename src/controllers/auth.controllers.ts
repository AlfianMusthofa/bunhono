import type { Context } from "hono";
import bcrypt from "bcryptjs";
import { User } from "../models/user.model";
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
import { OtpCodes } from "../models/otp_codes";
import { RegisterUserServive } from "../service/user-service";
import { createAuthSession, hashToken } from "../service/auth-service";
import { rateLimit } from "../utils/rateLimiter";
import {
  requestPasswordReset,
  resetPassword as resetPasswordService,
} from "../service/password-reset-service";

const DUMMY_HASH = bcrypt.hashSync("dummy-password", 10);

const publicUser = (u: User) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  image: u.image,
});

export class AuthController {
  static async login(c: Context) {
    const parsed = loginSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ message: "Invalid input" }, 400);
    const { email, password } = parsed.data;

    const user = await User.findOne({ where: { email } });

    const match = await bcrypt.compare(password, user?.password ?? DUMMY_HASH);

    if (!user || !match) {
      return c.json({ message: "Email or password is incorrect" }, 401);
    }

    const session = await createAuthSession(user);
    return c.json({
      message: "Login Success",
      user: publicUser(user),
      ...session,
    });
  }

  static async logout(c: Context) {
    const body = await c.req.json().catch(() => null);
    const refreshToken = body?.refreshToken;

    if (typeof refreshToken === "string" && refreshToken) {
      await RefreshToken.destroy({
        where: { tokenHash: hashToken(refreshToken) },
      });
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

    const consumed = await RefreshToken.destroy({
      where: { userId: payload.id, tokenHash: hashToken(refreshToken) },
    });
    if (consumed === 0) {
      return c.json({ message: "Invalid refresh token" }, 401);
    }

    const user = await User.findByPk(payload.id);
    if (!user) return c.json({ message: "Invalid refresh token" }, 401);

    const session = await createAuthSession(user);
    return c.json(session);
  }

  static async me(c: Context) {
    const authUser = c.get("user") as { id: number };

    if (!authUser?.id) {
      return c.json({ message: "Unauthorized" }, 401);
    }

    const user = await User.findByPk(authUser.id, {
      attributes: ["id", "name", "email", "image"],
    });

    if (!user) {
      return c.json({ message: "User not found" }, 404);
    }

    return c.json(user);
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
      const otp = generateOTP();

      const existingEmail = await User.findOne({
        where: { email },
      });

      if (existingEmail) {
        return c.json(
          {
            success: false,
            message: "Email already registered.",
          },
          400,
        );
      }

      await OtpCodes.destroy({
        where: {
          email,
          isUsed: false,
        },
      });

      await OtpCodes.create({
        email,
        code: otp,
        expiresAt: new Date(Date.now() + 5 * 60 * 1000),
      });

      await sendOTP(email, otp);

      return c.json({
        success: true,
        message: "OTP has been send!",
      });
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
      const { name, email, password, otp } = parsed.data;

      const otpData = await OtpCodes.findOne({
        where: {
          email,
          code: otp,
          isUsed: false,
        },
        order: [["createdAt", "DESC"]],
      });

      if (!otpData) {
        return c.json(
          {
            success: false,
            message: "OTP is not valid!",
          },
          400,
        );
      }

      if (otpData.expiresAt < new Date()) {
        return c.json(
          {
            success: false,
            message: "OTP is not valid!",
          },
          400,
        );
      }

      const user = await RegisterUserServive(name, email, password);

      otpData.isUsed = true;
      await otpData.save();

      const { accessToken, refreshToken } = await createAuthSession(user);

      return c.json({
        message: "Register Success",
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          image: user.image,
        },
        accessToken,
        refreshToken,
      });
    } catch (error) {
      console.error(error);
      return c.json(
        {
          success: false,
          message: "Something wrong!",
        },
        500,
      );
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
