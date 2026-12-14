import nodemailer from "nodemailer";
import { buildTicketEmail, type TicketEvent } from "./ticketEmail";

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.PASS_USER,
  },
});

const QR_CID = "qrcode";

export const SendTicketEmail = async (
  to: string,
  qrBase64: string,
  event: TicketEvent,
  recipientName?: string,
) => {
  if (!process.env.EMAIL_USER || !process.env.PASS_USER) {
    throw new Error("EMAIL_USER and PASS_USER must be set");
  }

  const base64Data = qrBase64.replace(/^data:image\/\w+;base64,/, "");
  const qrBuffer = Buffer.from(base64Data, "base64");
  if (qrBuffer.length === 0) {
    throw new Error("QR code image is empty");
  }

  const { subject, html, text } = buildTicketEmail({
    event,
    recipientName,
    qrCid: QR_CID,
  });

  await transporter.sendMail({
    from: `"ElevateHub" <${process.env.EMAIL_USER}>`,
    to,
    subject,
    text,
    html,
    attachments: [
      {
        filename: "tiket-qr.png",
        content: qrBuffer,
        cid: QR_CID,
        contentDisposition: "inline",
      },
    ],
  });
};
