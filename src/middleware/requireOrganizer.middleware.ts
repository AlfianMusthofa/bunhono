import type { Context, Next } from "hono";
import { Organizers } from "../models/organizers.model";

export const requireOrganizer = async (c: Context, next: Next) => {
  const user = c.get("user");

  if (!user || user.role !== "organizer") {
    return c.json({ message: "Forbidden" }, 403);
  }

  const organizer = await Organizers.findOne({
    where: { ownerUserId: user.id },
  });

  if (!organizer) {
    return c.json({ message: "Organizer profile not found" }, 403);
  }

  c.set("organizer", organizer);
  await next();
};
