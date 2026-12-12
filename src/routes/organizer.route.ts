import { OrganizerController } from "../controllers/organizer.controllers";
import { Hono } from "hono";
import { authMiddleware } from "../middleware/auth.middleware";
import { rateLimitMiddleware } from "../middleware/rateLimiter.middleware";
import { AuthController } from "../controllers/auth.controllers";

const route = new Hono();

route.get("/", OrganizerController.getAllOrganizer);

route.get("/slug/:slug", OrganizerController.getOrganizerBySlug);

route.get(
  "/:slug/events/upcoming",
  OrganizerController.getUpcomingEventsController,
);

route.post(
  "/:id/follow",
  authMiddleware,
  rateLimitMiddleware("organizer-follow", 30, 60),
  OrganizerController.followController,
);

route.delete(
  "/:id/follow",
  authMiddleware,
  rateLimitMiddleware("organizer-follow", 30, 60),
  OrganizerController.unfollowController,
);

route.get(
  "/:id/follow/status",
  authMiddleware,
  rateLimitMiddleware("organizer-follow-status", 120, 60),
  OrganizerController.isFollowingController,
);

export default route;
