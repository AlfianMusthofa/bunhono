import { ApiError } from "./ApiError";

export class PaymentRequiredError extends ApiError {
  constructor(message = "A completed payment is required to join this event") {
    super(message, 402);
  }
}
