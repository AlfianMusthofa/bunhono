import "dotenv/config";
import app from "./app";
import { connectDb, sequelize } from "./config/database";
import "./models/assosiation";
import redisClient, { connectRedis } from "./config/redis";
import { OtpCodes } from "./models/otp_codes";

const PORT = Number(process.env.PORT ?? 3000);

try {
  await connectDb();
  await connectRedis();

  // OTP registration must work in production too, where the full model sync is skipped.
  // sync() creates the table if it is missing and does not alter an existing table.
  await OtpCodes.sync();

  if (process.env.NODE_ENV !== "production") {
    await sequelize.sync({ alter: true });
  }

  if (process.env.RUN_JOBS !== "false") {
    await import("./jobs/eventStatus.job");
    await import("./jobs/ReminderMail.job");
    await import("./jobs/authCleanup.job");
  }

  console.log("Server ready");
} catch (err) {
  console.error("Startup error:", err);
  process.exit(1);
}

const shutdown = async (signal: string) => {
  console.log(`${signal} received, shutting down...`);
  try {
    await Promise.allSettled([sequelize.close(), redisClient.quit()]);
  } finally {
    process.exit(0);
  }
};
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("unhandledRejection", (reason) =>
  console.error("Unhandled rejection:", reason),
);

export default {
  port: PORT,
  fetch: app.fetch,
};
