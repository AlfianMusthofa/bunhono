import type { Context } from "hono";
import { PaymentService } from "../service/payment-service";
import { ApiError } from "../errors/ApiError";
import { timingSafeEqual } from "node:crypto";

export class PaymentController {
  static async xenditInvoiceWebhook(c: Context) {
    const configuredToken = process.env.XENDIT_CALLBACK_TOKEN;
    if (!configuredToken) {
      console.error("XENDIT_CALLBACK_TOKEN is not configured");
      return c.json({ message: "Webhook is not configured" }, 500);
    }

    const receivedToken = c.req.header("x-callback-token");
    if (!receivedToken) {
      return c.json({ message: "Unauthorized webhook" }, 401);
    }

    const expected = Buffer.from(configuredToken);
    const received = Buffer.from(receivedToken);
    if (
      expected.length !== received.length ||
      !timingSafeEqual(expected, received)
    ) {
      return c.json({ message: "Unauthorized webhook" }, 401);
    }

    let payload: unknown;
    try {
      payload = await c.req.json();
    } catch {
      return c.json({ message: "Invalid webhook payload" }, 400);
    }

    if (
      typeof payload !== "object" ||
      payload === null ||
      (!("external_id" in payload) && !("externalId" in payload)) ||
      !("status" in payload) ||
      typeof payload.status !== "string" ||
      !("amount" in payload) ||
      typeof payload.amount !== "number" ||
      !("currency" in payload) ||
      typeof payload.currency !== "string"
    ) {
      return c.json({ message: "Invalid webhook payload" }, 400);
    }

    const externalId =
      "external_id" in payload ? payload.external_id : payload.externalId;
    if (typeof externalId !== "string") {
      return c.json({ message: "Invalid webhook payload" }, 400);
    }

    try {
      const result = await PaymentService.handleInvoiceWebhook({
        externalId,
        status: payload.status,
        amount: payload.amount,
        currency: payload.currency,
        paidAmount:
          "paid_amount" in payload && typeof payload.paid_amount === "number"
            ? payload.paid_amount
            : "paidAmount" in payload && typeof payload.paidAmount === "number"
              ? payload.paidAmount
            : undefined,
        paidAt:
          "paid_at" in payload && typeof payload.paid_at === "string"
            ? payload.paid_at
            : "paidAt" in payload && typeof payload.paidAt === "string"
              ? payload.paidAt
            : undefined,
        paymentMethod:
          "payment_method" in payload &&
          typeof payload.payment_method === "string"
            ? payload.payment_method
            : "paymentMethod" in payload &&
                typeof payload.paymentMethod === "string"
              ? payload.paymentMethod
            : undefined,
      });

      return c.json(result, 200);
    } catch (error) {
      if (error instanceof ApiError) {
        return c.json({ message: error.message }, error.status as 400 | 404);
      }

      console.error("Xendit invoice webhook error:", error);
      return c.json({ message: "Failed to process webhook" }, 500);
    }
  }

  static async createPayment(c: Context) {
    try {
      const user = c.get("user");

      if (!user) {
        return c.json(
          {
            message: "Unauthorized",
          },
          401,
        );
      }

      let body: unknown;
      try {
        body = await c.req.json();
      } catch {
        return c.json({ message: "Request body must be valid JSON" }, 400);
      }
      const eventId =
        typeof body === "object" && body !== null && "eventId" in body
          ? Number(body.eventId)
          : Number.NaN;

      if (!Number.isInteger(eventId) || eventId <= 0) {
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
        user.email,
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

      if (error instanceof ApiError) {
        return c.json({ message: error.message }, error.status as 400 | 404);
      }

      return c.json(
        {
          message: "Failed to create payment",
        },
        500,
      );
    }
  }
}
