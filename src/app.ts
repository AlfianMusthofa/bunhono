import { Hono } from "hono";
import userRoute from "./routes/user.route";
import authRoute from "./routes/auth.route";
import eventRoute from "./routes/event.route";
import categoryRoute from "./routes/category.route";
import mentorRoute from "./routes/mentor.route";
import { serveStatic } from "hono/bun";
import { cors } from "hono/cors";
import statusRoute from "./routes/status.route";
import certif from "./routes/certificate.route";
import report from "./routes/report.route";
import articles from "./routes/article.route";
import comments from "./routes/comment.route";
import reviews from "./routes/review.route";
import chat from "./routes/aichat.route";
import emailRoute from "./routes/email.route";
import organizer from "./routes/organizer.route";
import payment from "./routes/payment.route";

import { secureHeaders } from "hono/secure-headers";
import { bodyLimit } from "hono/body-limit";
import { rateLimitMiddleware } from "./middleware/rateLimiter.middleware";
import { HTTPException } from "hono/http-exception";
import { ZodError } from "zod";
import { UniqueConstraintError } from "sequelize";
import { ApiError } from "./errors/ApiError";
import type { ContentfulStatusCode } from "hono/utils/http-status";

const app = new Hono();

const allowedOrigins = (process.env.CORS_ORIGINS ?? "http://localhost:5173")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins,
    allowHeaders: [
      "Content-Type",
      "Authorization",
      "ngrok-skip-browser-warning",
    ],
    allowMethods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    maxAge: 600,
  }),
);

app.use(secureHeaders({ crossOriginResourcePolicy: "cross-origin" }));

app.use("/uploads/*", serveStatic({ root: "./" }));

app.use(
  bodyLimit({
    maxSize: 6 * 1024 * 1024,
    onError: (c) => c.json({ message: "Payload too large" }, 413),
  }),
);

app.use(
  "*",
  rateLimitMiddleware("global", 300, 60, undefined, { failOpen: true }),
);

app.get("/", (c) => c.text("API Bun Hono"));

app.route("/users", userRoute);
app.route("/auth", authRoute);
app.route("/events", eventRoute);
app.route("/category", categoryRoute);
app.route("/mentors", mentorRoute);
app.route("/status", statusRoute);
app.route("/certificate", certif);
app.route("/report", report);
app.route("/articles", articles);
app.route("/comments", comments);
app.route("/reviews", reviews);
app.route("/ai", chat);
app.route("/email", emailRoute);
app.route("/organizer", organizer);
app.route("/payments", payment);

app.notFound((c) => c.json({ message: "Not found" }, 404));

app.onError((err, c) => {
  if (err instanceof HTTPException) return err.getResponse();
  if (err instanceof ZodError) return c.json({ message: "Invalid input" }, 400);
  if (err instanceof UniqueConstraintError) {
    return c.json({ message: "Data already exists" }, 409);
  }
  if (err instanceof ApiError && err.status < 500) {
    return c.json({ message: err.message }, err.status as ContentfulStatusCode);
  }
  console.error(err);
  return c.json({ message: "Internal server error" }, 500);
});

export default app;
