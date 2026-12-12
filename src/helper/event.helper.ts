import type { Context } from "hono";
import { BadRequestError } from "../errors/BadRequestError";
import { saveImage } from "../utils/upload";

const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

const optText = (formData: FormData, key: string) => {
  const value = formData.get(key);
  return typeof value === "string" ? value : undefined;
};

const optNumber = (formData: FormData, key: string) => {
  const value = formData.get(key);
  if (typeof value !== "string" || value.trim() === "") return undefined;
  return Number(value);
};

export class EventHelper {
  static async uploadEventImage(image: File) {
    if (!ALLOWED_IMAGE_TYPES.includes(image.type)) {
      throw new BadRequestError("Image must be JPG, PNG, or WEBP");
    }
    if (image.size > 2_000_000) {
      throw new BadRequestError("Image max size 2MB");
    }
    const uploaded = await saveImage(image);
    return uploaded.secure_url as string;
  }

  static parseEventUpdateForm = (formData: FormData) => {
    const image = formData.get("image");
    return {
      title: optText(formData, "title"),
      description: optText(formData, "description"),
      location: optText(formData, "location"),
      meetingLink: optText(formData, "meetingLink"),
      locationType: optText(formData, "locationType"),
      priceType: optText(formData, "priceType"),
      price: optNumber(formData, "price"),
      startAtRaw: optText(formData, "startAt"),
      endAtRaw: optText(formData, "endAt"),
      mentorId: optNumber(formData, "mentorId"),
      categoryId: optNumber(formData, "categoryId"),
      statusId: optNumber(formData, "statusId"),
      capacity: optNumber(formData, "capacity"),
      image: image instanceof File ? image : null,
    };
  };

  static parseEventId = (c: Context) => {
    const id = Number(c.req.param("id"));
    if (!Number.isInteger(id) || id <= 0) {
      throw new BadRequestError("Invalid event id");
    }
    return id;
  };
}
