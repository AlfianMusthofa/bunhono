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

mentorRoute.get("/admin", authMiddleware, requireAdmin, getAdminMentors);

mentorRoute.get(
  "/organizer",
  authMiddleware,
  requireOrganizer,
  getOrganizerMentors,
);

mentorRoute.put("/:id", authMiddleware, requireOrganizer, updateMentor);

mentorRoute.post("/organizer", authMiddleware, requireOrganizer, addMentor);

mentorRoute.post("/admin", authMiddleware, requireAdmin, adminAddMentor);

export default mentorRoute;
