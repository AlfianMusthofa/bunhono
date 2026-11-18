import { Op } from "sequelize";
import { OtpCodes } from "../models/otp_codes";
import { RefreshToken } from "../models/refreshToken.model";

const INTERVAL_MS = 60 * 60 * 1000;
const OTP_KEEP_MS = 24 * 60 * 60 * 1000;

export const cleanupAuthData = async () => {
  const now = new Date();

  const [tokens, otps] = await Promise.all([
    RefreshToken.destroy({ where: { expiresAt: { [Op.lt]: now } } }),
    OtpCodes.destroy({
      where: { expiresAt: { [Op.lt]: new Date(now.getTime() - OTP_KEEP_MS) } },
    }),
  ]);

  if (tokens || otps) {
    console.log(
      `[auth-cleanup] removed ${tokens} refresh tokens, ${otps} otp codes`,
    );
  }
};

const run = () =>
  cleanupAuthData().catch((err) => console.error("[auth-cleanup] failed", err));

run();
setInterval(run, INTERVAL_MS);
