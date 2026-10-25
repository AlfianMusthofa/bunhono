import type { Context } from "hono";
import { PaymentService } from "../service/payment-service";

export class PaymentController {
  static async createPayment(c: Context) {
    try {
      const user = c.get("user");

      if (!user) {
        return c.json(
          {
            message: "Unauthorized",
          },
          400,
        );
      }

      const body = await c.req.json();
      const eventId = Number(body.eventId);

      if (!eventId || Number.isNaN(eventId)) {
        return c.json(
          {
            message: "eventId is required",
          },
          400,
        );
      }

      const payment = await PaymentService.createPaymentService(
        user.id,
        eventId,
      );

      return c.json(
        {
          message: "Payment created succesfully",
          data: payment,
        },
        201,
      );
    } catch (error) {
      console.error("Create payment error:", error);

      return c.json(
        {
          message:
            error instanceof Error ? error.message : "Failed to create payment",
        },
        500,
      );
    }
  }
}
