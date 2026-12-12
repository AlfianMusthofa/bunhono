import { User } from "../models/user.model";
import { Organizers } from "../models/organizers.model";
import { createMiddleware } from "hono/factory";
import type { AppEnv } from "./auth.middleware";

export const requireOrganizer = createMiddleware<AppEnv>(async (c, next) => {
  const authUser = c.get("user");

  const user = await User.findByPk(authUser.id, {
    attributes: ["id", "role"],
  });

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
});
