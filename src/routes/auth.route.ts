import { Hono } from "hono";
import { authMiddleware } from "../middleware/auth.middleware";
import { AuthController } from "../controllers/auth.controllers";
import { rateLimitMiddleware } from "../middleware/rateLimiter.middleware";

const authRoute = new Hono();

authRoute.post(
  "/login",
  rateLimitMiddleware("login", 5, 60),
  AuthController.login,
);
authRoute.post(
  "/admin/login",
  rateLimitMiddleware("admin-login", 5, 60),
  AuthController.adminLogin,
);
authRoute.post(
  "/organizer/login",
  rateLimitMiddleware("organizer-login", 5, 60),
  AuthController.organizerLogin,
);
authRoute.post(
  "/refresh",
  rateLimitMiddleware("refresh", 30, 60),
  AuthController.refresh,
);
authRoute.post(
  "/send-otp",
  rateLimitMiddleware("otp", 3, 300),
  AuthController.sendOTPReg,
);
authRoute.post(
  "/verify-otp",
  rateLimitMiddleware("otp-verify", 10, 300),
  AuthController.verifyOTP,
);
authRoute.post(
  "/logout",
  rateLimitMiddleware("logout", 30, 60),
  AuthController.logout,
);
authRoute.get("/me", authMiddleware, AuthController.me);

authRoute.post(
  "/forgot-password",
  rateLimitMiddleware("forgot-password", 5, 900),
  AuthController.forgotPassword,
);
authRoute.post(
  "/reset-password",
  rateLimitMiddleware("reset-password", 10, 900),
  AuthController.resetPassword,
);

export default authRoute;
