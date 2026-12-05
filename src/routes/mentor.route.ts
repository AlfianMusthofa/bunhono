import {
  addMentor,
  adminAddMentor,
  getAdminMentors,
  getAllMentors,
  getOrganizerMentors,
  updateMentor,
} from "../controllers/mentor.controllers";
import { Hono } from "hono";
import { authMiddleware } from "../middleware/auth.middleware";
import { requireOrganizer } from "../middleware/requireOrganizer.middleware";
import { requireAdmin } from "../middleware/requireAdmin.middleware";

const mentorRoute = new Hono();

mentorRoute.get("/", getAllMentors);

mentorRoute.get(
  "/admin/mentors",
  authMiddleware,
  requireAdmin,
  getAdminMentors,
);

mentorRoute.get(
  "/organizer/mentors",
  authMiddleware,
  requireOrganizer,
  getOrganizerMentors,
);

mentorRoute.put("/:id", authMiddleware, requireOrganizer, updateMentor);

mentorRoute.post(
  "/organizer/mentors",
  authMiddleware,
  requireOrganizer,
  addMentor,
);

mentorRoute.post(
  "/admin/mentors",
  authMiddleware,
  requireAdmin,
  adminAddMentor,
);

export default mentorRoute;
