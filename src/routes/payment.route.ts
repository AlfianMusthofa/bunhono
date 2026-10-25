import { Hono } from "hono";
import { PaymentController } from "../controllers/payment.controller";
import { authMiddleware } from "../middleware/auth.middleware";

const route = new Hono();

route.post("/", authMiddleware, PaymentController.createPayment);

export default route;
