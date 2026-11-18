import { z } from "zod";

const email = z.string().trim().toLowerCase().email().max(255);
export const forgotPasswordSchema = z.object({ email });

export const registeredSchema = z.object({
  name: z.string().min(3),
  email,
  password: z.string().min(6),
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

export const sendOtpSchema = z.object({ email });

export const verifyOtpSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email,
  password: z.string().min(8).max(72),
  otp: z.string().regex(/^\d{6}$/),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(32).max(128),
  password: z.string().min(8).max(72),
});
