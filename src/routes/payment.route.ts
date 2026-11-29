import { Hono } from "hono";
import { PaymentController } from "../controllers/payment.controller";
import { authMiddleware } from "../middleware/auth.middleware";

const route = new Hono();

route.post("/webhook/xendit/invoice", PaymentController.xenditInvoiceWebhook);
route.post("/", authMiddleware, PaymentController.createPayment);

export default route;
