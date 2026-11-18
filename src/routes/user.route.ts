import { Hono } from "hono";
import {
  getUser,
  getUserById,
  updateMe,
  userEventHistory,
} from "../controllers/user.controllers";
import { authMiddleware } from "../middleware/auth.middleware";
import { rateLimitMiddleware } from "../middleware/rateLimiter.middleware";

const userRoute = new Hono();

userRoute.get(
  "/",
  rateLimitMiddleware("users", 60, 60),
  authMiddleware,
  getUser,
);

userRoute.get("/me/history", authMiddleware, userEventHistory);
userRoute.patch(
  "/me",
  rateLimitMiddleware("user-update", 20, 60),
  authMiddleware,
  updateMe,
);

userRoute.get("/:id", rateLimitMiddleware("user-public", 60, 60), getUserById);

export default userRoute;
