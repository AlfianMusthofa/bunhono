import { z } from "zod";

const email = z.string().trim().toLowerCase().email().max(255);
const PHONE_REGEX = /^(\+62|62|0)8\d{8,12}$/;
export const forgotPasswordSchema = z.object({ email });
export const sendOtpSchema = z.object({ email });

const phone = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s\-().]/g, ""))
  .pipe(z.string().regex(PHONE_REGEX, "Invalid phone number"))
  .transform((v) => `+62${v.replace(/^(\+62|62|0)/, "")}`);

export const registeredSchema = z.object({
  name: z.string().min(3),
  email,
  password: z.string().min(6),
});

export const loginSchema = z.object({
  email,
  password: z.string().min(6),
});

export const verifyOtpSchema = z
  .object({
    accountType: z.enum(["user", "organizer"]).default("user"),
    name: z.string().trim().min(2).max(100),
    phone: phone.optional(),
    email,
    password: z.string().min(6).max(72),
    otp: z.string().regex(/^\d{6}$/),
  })
  .superRefine((data, ctx) => {
    if (data.accountType === "organizer" && !data.phone) {
      ctx.addIssue({
        code: "custom",
        path: ["phone"],
        message: "Phone is required",
      });
    }
  });

export const resetPasswordSchema = z.object({
  token: z.string().min(32).max(128),
  password: z.string().min(8).max(72),
});
