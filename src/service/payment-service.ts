import { Xendit } from "xendit-node";
import { Event } from "../models/event.model";
import { Payment } from "../models/payment.model";
import { NotFoundError } from "../errors/NotFoundError";
import { BadRequestError } from "../errors/BadRequestError";

const xendit = new Xendit({
  secretKey: process.env.XENDIT_SECRET_KEY!,
});

export class PaymentService {
  static async createPaymentService(userId: number, eventId: number) {
    const event = await Event.findByPk(eventId);

    if (!event) {
      throw new NotFoundError("Event not found!");
    }

    if (event.priceType !== "paid") {
      throw new BadRequestError("This event is free!");
    }

    if (event.price || event.price <= 0) {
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

    const invoice = await xendit.Invoice.createInvoice({
      data: {
        externalId: `event-${eventId}-user-${userId}-${Date.now()}`,
        amount: event.price,
        payerEmail: undefined,
        description: `Payment for event: ${event.title}`,
        invoiceDuration: 86400,
        successRedirectUrl: `${process.env.FRONTEND_URL}/payment/success`,
        failureRedirectUrl: `${process.env.FRONTEND_URL}/payment/failed`,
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
}
