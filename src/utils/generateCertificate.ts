import PDFDocument from "pdfkit";
import { createCanvas, loadImage } from "canvas";
import path from "path";

const fontPath = path.join(
  process.cwd(),
  "src/assets/fonts/GreatVibes-Regular.ttf",
);

export const generateCertificate = async ({
  templateUrl,
  participantName,
}: {
  templateUrl: string;
  participantName: string;
}) => {
  const image = await loadImage(templateUrl);

  const canvas = createCanvas(image.width, image.height);
  const ctx = canvas.getContext("2d");

  ctx.drawImage(image, 0, 0);

  const imageBuffer = canvas.toBuffer("image/png");

  const doc = new PDFDocument({
    size: [canvas.width, canvas.height],
  });

  const buffers: Uint8Array[] = [];

  doc.on("data", buffers.push.bind(buffers));

  doc.image(imageBuffer, 0, 0, {
    width: canvas.width,
    height: canvas.height,
  });

  doc.font(fontPath).fontSize(100).fillColor("#000");
  const textHeight = doc.heightOfString(participantName, {
    width: canvas.width,
    lineBreak: false,
  });
  doc.text(participantName, 0, (canvas.height - textHeight) / 2, {
    width: canvas.width,
    align: "center",
    lineBreak: false,
  });

  doc.end();

  return new Promise<Buffer>((resolve) => {
    doc.on("end", () => {
      resolve(Buffer.concat(buffers));
    });
  });
};
