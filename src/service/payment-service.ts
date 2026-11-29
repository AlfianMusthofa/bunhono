import { Xendit } from "xendit-node";
import { Event } from "../models/event.model";
import { Payment } from "../models/payment.model";
import { NotFoundError } from "../errors/NotFoundError";
import { BadRequestError } from "../errors/BadRequestError";
import { Op } from "sequelize";
import { nanoid } from "nanoid";
import QRCode from "qrcode";
import { User } from "../models/user.model";
import { EventService } from "./event-service";
import { SendTicketEmail } from "../utils/SendTicketEmail";

export class PaymentService {
  static async createPaymentService(
    userId: number,
    eventId: number,
    payerEmail?: string,
  ) {
    const event = await Event.findByPk(eventId);

    if (!event) {
      throw new NotFoundError("Event not found!");
    }

    if (event.priceType !== "paid") {
      throw new BadRequestError("This event is free!");
    }

    if (
      typeof event.price !== "number" ||
      !Number.isInteger(event.price) ||
      event.price <= 0
    ) {
      throw new BadRequestError("Event price is not valid!");
    }

    const existingPayment = await Payment.findOne({
      where: {
        userId,
        eventId,
        status: "PENDING",
      },
      order: [["createdAt", "DESC"]],
    });

    if (existingPayment) {
      return {
        paymentId: existingPayment.id,
        paymentUrl: existingPayment.paymentUrl,
        status: existingPayment.status,
      };
    }

    const secretKey = process.env.XENDIT_SECRET_KEY;
    const frontendUrl = process.env.FRONTEND_URL;

    if (!secretKey) {
      throw new Error("Xendit is not configured");
    }
    if (!frontendUrl) {
      throw new Error("Payment redirect URLs are not configured");
    }

    const frontendBaseUrl = frontendUrl.replace(/\/+$/, "");
    const eventQuery = `eventId=${encodeURIComponent(String(eventId))}`;

    const xendit = new Xendit({ secretKey });
    const invoice = await xendit.Invoice.createInvoice({
      data: {
        externalId: `event-${eventId}-user-${userId}-${Date.now()}`,
        amount: event.price,
        payerEmail,
        description: `Payment for event: ${event.title}`,
        invoiceDuration: 86400,
        successRedirectUrl: `${frontendBaseUrl}/payment/success?${eventQuery}`,
        failureRedirectUrl: `${frontendBaseUrl}/payment/failed?${eventQuery}`,
      },
    });

    const payment = await Payment.create({
      userId,
      eventId,
      amount: event.price,
      currency: event.currency,
      externalId: invoice.externalId,
      paymentUrl: invoice.invoiceUrl,
      status: "PENDING",
      expiresAt: invoice.expiryDate ? new Date(invoice.expiryDate) : null,
    });

    return {
      paymentId: payment.id,
      externalId: payment.externalId,
      paymentUrl: payment.paymentUrl,
      amount: payment.amount,
      currency: payment.currency,
      status: payment.status,
    };
  }

  static async handleInvoiceWebhook(payload: {
    externalId: string;
    status: string;
    amount: number;
    currency: string;
    paidAmount?: number;
    paidAt?: string;
    paymentMethod?: string;
  }) {
    const payment = await Payment.findOne({
      where: { externalId: payload.externalId },
    });

    if (!payment) {
      // Xendit's dashboard test callback may not reference an invoice stored here.
      // Acknowledge it so Xendit can save the callback URL; no payment is changed.
      console.warn("Ignoring Xendit invoice webhook for unknown external ID");
      return {
        received: true,
        updated: false,
        ignored: true,
        reason: "payment_not_found",
      };
    }

    if (
      payment.amount !== payload.amount ||
      payment.currency.toUpperCase() !== payload.currency.toUpperCase()
    ) {
      throw new BadRequestError("Invoice details do not match payment");
    }

    if (payload.status !== "PAID" && payload.status !== "EXPIRED") {
      return { received: true, updated: false, status: payment.status };
    }

    if (
      payload.status === "PAID" &&
      payload.paidAmount !== undefined &&
      payload.paidAmount !== payment.amount
    ) {
      throw new BadRequestError("Paid amount does not match payment");
    }

    const canPromoteExpiredToPaid =
      payment.status === "EXPIRED" && payload.status === "PAID";
    if (
      payment.status !== "PENDING" &&
      !canPromoteExpiredToPaid &&
      !(payment.status === "PAID" && payload.status === "PAID")
    ) {
      return { received: true, updated: false, status: payment.status };
    }

    const nextStatus = payload.status;
    const [updatedCount] =
      payment.status === "PAID"
        ? [0]
        : await Payment.update(
            {
              status: nextStatus,
              ...(nextStatus === "PAID"
                ? {
                    paidAt:
                      payload.paidAt &&
                      !Number.isNaN(Date.parse(payload.paidAt))
                        ? new Date(payload.paidAt)
                        : new Date(),
                    paymentMethod: payload.paymentMethod ?? null,
                  }
                : {}),
            },
            {
              where: {
                id: payment.id,
                status: {
                  [Op.in]: [
                    "PENDING",
                    ...(payload.status === "PAID" ? ["EXPIRED"] : []),
                  ],
                },
              },
            },
          );

    const currentPayment = await Payment.findByPk(payment.id);
    let registered = false;

    if (currentPayment?.status === "PAID") {
      const { participant, created } = await EventService.joinEventService(
        payment.userId,
        payment.eventId,
        `EVT-${payment.eventId}-${nanoid(6)}`,
      );
      registered = true;

      if (created) {
        const [user, event] = await Promise.all([
          User.findByPk(payment.userId),
          Event.findByPk(payment.eventId),
        ]);
        if (user?.email && event?.locationType === "offline") {
          try {
            const qrCode = await QRCode.toDataURL(participant.ticketCode);
            await SendTicketEmail(user.email, qrCode, {
              title: event.title,
              location: event.location,
              date: event.startAt,
            });
          } catch (error) {
            console.error("Failed to send paid event ticket email:", error);
          }
        }
      }
    }

    return {
      received: true,
      updated: updatedCount > 0,
      status: currentPayment?.status ?? payment.status,
      registered,
    };
  }
}
