import { Hono } from "hono";
import { authMiddleware } from "../middleware/auth.middleware";
import {
  checkinParticipant,
  getEventParticipants,
} from "../controllers/eventParticipant.controllers";
import { getMyReview } from "../controllers/review.controllers";
import { EventContoller } from "../controllers/event.controllers";
import { requireAdmin } from "../middleware/requireAdmin.middleware";
import { requireOrganizer } from "../middleware/requireOrganizer.middleware";

const eventRoute = new Hono();

eventRoute.get("/", EventContoller.getAllEvents);

eventRoute.post(
  "/admin",
  authMiddleware,
  requireAdmin,
  EventContoller.adminCreateEvent,
);

eventRoute.post(
  "/organizer",
  authMiddleware,
  requireOrganizer,
  EventContoller.createEvent,
);

eventRoute.get("/upcoming", EventContoller.getUpcomingEventsController);

eventRoute.get(
  "/admin",
  authMiddleware,
  requireAdmin,
  EventContoller.getAdminEvents,
);

eventRoute.get(
  "/organizer",
  authMiddleware,
  requireOrganizer,
  EventContoller.getOrganizerEvents,
);

eventRoute.get(
  "/totalHistory",
  authMiddleware,
  EventContoller.countUserHistory,
);

eventRoute.get(
  "/dashboard/participants/monthly",
  EventContoller.getParticipantsMonthlyChart,
);

eventRoute.get("/charts/monthly", EventContoller.getEventMonthlyChart);
eventRoute.post("/checkin", checkinParticipant);

eventRoute.patch(
  "/admin/:id",
  authMiddleware,
  requireAdmin,
  EventContoller.updateAdminEvent,
);

eventRoute.patch(
  "/organizer/:id",
  authMiddleware,
  requireOrganizer,
  EventContoller.updateOrganizerEvent,
);

eventRoute.post("/:id/join", authMiddleware, EventContoller.joinEvent);
eventRoute.get("/:id", EventContoller.getEventById);
eventRoute.get("/:id/participants", getEventParticipants);
eventRoute.get("/slug/:slug", EventContoller.getEventBySlug);

eventRoute.get("/:eventId/my-review", authMiddleware, getMyReview);

export default eventRoute;
