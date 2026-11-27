import { createHmac } from "node:crypto";

const OTP_HASH_SECRET = process.env.OTP_HASH_SECRET ?? process.env.JWT_SECRET;
if (!OTP_HASH_SECRET || OTP_HASH_SECRET.length < 32) {
  throw new Error("OTP_HASH_SECRET or a 32-character JWT_SECRET must be set");
}

const OTP_HASH_KEY = createHmac("sha256", OTP_HASH_SECRET)
  .update("bunhono:otp-storage:v1")
  .digest();

export const hashOTP = (email: string, code: string): string =>
  createHmac("sha256", OTP_HASH_KEY)
    .update(`${email.trim().toLowerCase()}:${code}`)
    .digest("hex");
