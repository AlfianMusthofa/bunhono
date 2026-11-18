import nodemailer from "nodemailer";
import { randomInt } from "node:crypto";

const { EMAIL_USER, PASS_USER } = process.env;
if (!EMAIL_USER || !PASS_USER) {
  throw new Error("EMAIL_USER and PASS_USER must be set");
}

export function generateOTP(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: { user: EMAIL_USER, pass: PASS_USER }, // pakai App Password
  connectionTimeout: 10_000,
  greetingTimeout: 10_000,
  socketTimeout: 15_000,
});

export async function sendOTP(email: string, code: string) {
  await transporter.sendMail({
    from: `"Elevate Hub" <${EMAIL_USER}>`,
    to: email,
    subject: "Kode OTP Elevate Hub",
    text: `Kode OTP Anda: ${code}. Berlaku selama 5 menit. Jangan bagikan kode ini kepada siapa pun.`,
    html: `
      <h2>Elevate Hub</h2>
      <p>Kode OTP Anda:</p>
      <h1>${code}</h1>
      <p>Berlaku selama 5 menit. Jangan bagikan kode ini kepada siapa pun.</p>
      <p>Jika Anda tidak merasa meminta kode ini, abaikan email ini.</p>
    `,
  });
}

export async function sendPasswordResetEmail(email: string, link: string) {
  await transporter.sendMail({
    from: `"Elevate Hub" <${EMAIL_USER}>`,
    to: email,
    subject: "Atur ulang password Elevate Hub",
    text:
      `Kami menerima permintaan untuk mengatur ulang password akun Anda.\n\n` +
      `Buka tautan berikut (berlaku 30 menit, sekali pakai):\n${link}\n\n` +
      `Jika Anda tidak merasa meminta ini, abaikan email ini. Password Anda tidak akan berubah.`,
    html: `
      <h2>Elevate Hub</h2>
      <p>Kami menerima permintaan untuk mengatur ulang password akun Anda.</p>
      <p><a href="${link}">Atur ulang password</a></p>
      <p>Tautan berlaku selama 30 menit dan hanya bisa dipakai sekali.</p>
      <p>Jika Anda tidak merasa meminta ini, abaikan email ini. Password Anda tidak akan berubah.</p>
    `,
  });
}
