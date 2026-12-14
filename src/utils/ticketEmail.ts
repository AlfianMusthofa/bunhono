export type TicketEvent = {
  title: string;
  startAt: Date | string;
  endAt?: Date | string | null;
  locationType?: string | null;
  location?: string | null;
  meetingLink?: string | null;
};

type TicketEmailInput = {
  event: TicketEvent;
  recipientName?: string;
  qrCid?: string;
};

const BRAND = "#facc15";
const INK = "#111827";

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const dateFormat = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

const timeFormat = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const formatTime = (value: Date | string) =>
  timeFormat.format(new Date(value)).replace(".", ":");

const safeHttpUrl = (value?: string | null) => {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:"
      ? url.toString()
      : null;
  } catch {
    return null;
  }
};

const detailRow = (label: string, value: string) => `
  <tr>
    <td style="padding:0 0 18px 0;">
      <div style="font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#6b7280;">${label}</div>
      <div style="margin-top:4px;font-size:16px;font-weight:600;line-height:1.4;color:${INK};">${value}</div>
    </td>
  </tr>`;

export const buildTicketEmail = ({
  event,
  recipientName,
  qrCid = "qrcode",
}: TicketEmailInput) => {
  const title = escapeHtml(event.title);
  const isOnline = event.locationType === "online";
  const meetingLink = isOnline ? safeHttpUrl(event.meetingLink) : null;

  const dateText = dateFormat.format(new Date(event.startAt));
  const timeText = `${formatTime(event.startAt)}${
    event.endAt ? ` – ${formatTime(event.endAt)}` : ""
  } WIB`;

  const locationText = isOnline
    ? "Online"
    : escapeHtml(event.location?.trim() || "Lokasi akan diinformasikan");

  const greeting = recipientName
    ? `Halo ${escapeHtml(recipientName)}, kamu sudah terdaftar!`
    : "Kamu sudah terdaftar!";

  const meetingButton = meetingLink
    ? `
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 18px 0;">
        <tr>
          <td bgcolor="${INK}" style="border-radius:8px;">
            <a href="${escapeHtml(meetingLink)}" target="_blank"
               style="display:inline-block;padding:12px 20px;font-size:14px;font-weight:700;color:${BRAND};text-decoration:none;">
              Buka link meeting
            </a>
          </td>
        </tr>
      </table>`
    : "";

  const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light only">
  <meta name="supported-color-schemes" content="light only">
  <title>Tiket ${title}</title>
</head>
<body style="margin:0;padding:0;background-color:#f3f4f6;">
  <!-- teks pratinjau di daftar inbox -->
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">
    Tiketmu untuk ${title} sudah siap. Tunjukkan QR code saat check-in.
  </div>

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f3f4f6">
    <tr>
      <td align="center" style="padding:32px 16px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:480px;">

          <!-- brand -->
          <tr>
            <td align="center" style="padding:0 0 16px 0;font-family:Arial,Helvetica,sans-serif;font-size:20px;font-weight:700;color:${INK};">
              ElevateHub
            </td>
          </tr>

          <!-- kartu tiket -->
          <tr>
            <td style="font-family:Arial,Helvetica,sans-serif;background-color:#ffffff;border:1px solid #e5e7eb;border-radius:16px;overflow:hidden;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">

                <!-- kepala -->
                <tr>
                  <td bgcolor="${BRAND}" style="padding:24px;">
                    <div style="font-size:11px;font-weight:700;letter-spacing:2px;color:${INK};opacity:0.7;">E-TICKET</div>
                    <div style="margin-top:6px;font-size:22px;font-weight:700;line-height:1.3;color:${INK};">${title}</div>
                  </td>
                </tr>

                <!-- detail -->
                <tr>
                  <td style="padding:24px 24px 6px 24px;">
                    <p style="margin:0 0 20px 0;font-size:14px;line-height:1.5;color:#374151;">${greeting} Berikut tiketmu.</p>
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                      ${detailRow("Tanggal", escapeHtml(dateText))}
                      ${detailRow("Waktu", escapeHtml(timeText))}
                      ${detailRow("Lokasi", locationText)}
                    </table>
                    ${meetingButton}
                  </td>
                </tr>

                <!-- pemisah gaya tiket -->
                <tr>
                  <td style="padding:0 24px;">
                    <div style="border-top:2px dashed #e5e7eb;font-size:0;line-height:0;">&nbsp;</div>
                  </td>
                </tr>

                <!-- QR -->
                <tr>
                  <td align="center" style="padding:24px 24px 28px 24px;">
                    <div style="margin-bottom:16px;font-size:14px;color:#374151;">Tunjukkan QR code ini saat check-in</div>
                    <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center">
                      <tr>
                        <td bgcolor="#ffffff" style="padding:12px;border:2px solid ${BRAND};border-radius:12px;">
                          <img src="cid:${qrCid}" width="200" height="200" alt="QR code tiket"
                               style="display:block;width:200px;height:200px;border:0;">
                        </td>
                      </tr>
                    </table>
                    <div style="margin-top:16px;font-size:12px;line-height:1.5;color:#6b7280;">
                      Naikkan kecerahan layar agar QR mudah dipindai.<br>
                      Jangan bagikan QR ini ke orang lain.
                    </div>
                  </td>
                </tr>

              </table>
            </td>
          </tr>

          <!-- footer -->
          <tr>
            <td align="center" style="padding:20px 8px 0 8px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.5;color:#9ca3af;">
              Email ini dikirim otomatis oleh ElevateHub karena kamu mendaftar di event ini.
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    greeting,
    "",
    event.title,
    `Tanggal : ${dateText}`,
    `Waktu   : ${timeText}`,
    `Lokasi  : ${isOnline ? "Online" : event.location || "Akan diinformasikan"}`,
    meetingLink ? `Link meeting: ${meetingLink}` : "",
    "",
    "Tunjukkan QR code pada lampiran email ini saat check-in.",
    "Jangan bagikan QR ini ke orang lain.",
  ]
    .filter((line, i, arr) => line !== "" || arr[i - 1] !== "")
    .join("\n");

  // judul diisi organizer: buang baris baru agar aman di header email
  const subject = `Tiket kamu: ${event.title}`.replace(/[\r\n]+/g, " ");

  return { subject, html, text };
};
