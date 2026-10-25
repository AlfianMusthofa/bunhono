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
authRoute.post("/refresh", AuthController.refresh);
authRoute.post(
  "/send-otp",
  rateLimitMiddleware("otp", 3, 300),
  AuthController.sendOTPReg,
);
authRoute.post("/verify-otp", AuthController.verifyOTP);
authRoute.post("/logout", authMiddleware, AuthController.logout);
authRoute.get("/me", authMiddleware, AuthController.me);

export default authRoute;
