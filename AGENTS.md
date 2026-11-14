# AGENTS.md

## Quick facts
- Runtime: Bun (ESM). Entry: `src/server.ts` (exports Hono app for Bun). Dev: `bun --watch src/server.ts` (`bun run dev`), prod: `bun src/server.ts` (`bun run start`).
- Framework: Hono v4, MySQL via Sequelize v6 (`mysql2`), Redis (`redis` v6). Zod validation. JWT auth (access + refresh). Cloudinary, Nodemailer, Google Gemini, Xendit, pdfkit/canvas/qrcode/xlsx.
- App wiring: `src/app.ts` registers all routes/middleware, serves `uploads/*` as static (`hono/bun` serveStatic from `./`), enables CORS, connects Redis at import time. `src/server.ts` loads `dotenv/config`, imports `./models/assosiation`, connects DB, runs `sequelize.sync({ alter: true })`, starts on port 3000.
- Models/relations: `src/models/assosiation.ts` defines all associations (must stay loaded before sync). Many-to-many via `event_participants` (`EventParticipantModel`). Soft-delete style exists for articles (`paranoid`) per README.

## Commands
- Install: `bun install`
- Dev: `bun run dev` (or `bun --watch src/server.ts`)
- Start: `bun run start`
- Tests: `bun test` (no `test` script in package.json; tests are under `src/test/services/*.test.ts` using `bun:test` with module mocks)

## Environment
- No `.env.example` committed. Required keys seen in codebase: `DB_NAME`, `DB_USER`, `DB_PASS` (and optionally `DB_HOST`/`DB_DIALECT`), `JWT_SECRET`, `JWT_EXPIRES_IN`, `JWT_REFRESH_SECRET`, `JWT_REFRESH_EXPIRES_IN`, `CLOUDINARY_*`, `MAIL_HOST`, `MAIL_PORT`, `EMAIL_USER`, `PASS_USER`, `ADMIN_EMAIL`, `GEMINI_API_KEY`, `XENDIT_SECRET_KEY`. `.env` is gitignored.
- DB config hardcodes `host: "localhost"`, `dialect: "mysql"`, `logging: false` in `src/config/database.ts`. Ensure local MySQL running.
- Redis connects to `redis://localhost:6379` in `src/config/redis.ts`; app calls `connectRedis()` on load.

## Auth
- `authMiddleware` expects `Authorization: Bearer <token>` (case-sensitive header name check in implementation; be consistent). `optionalAuth` reads `Authorization` header and attaches `user` if valid, otherwise continues. Routes use either as shown in README.

## Background jobs
- Imported in `src/app.ts`: `./jobs/eventStatus.job` and `./jobs/ReminderMail.job` (also referenced). Schedules per README: both run hourly (`0 * * * *`) in Asia/Jakarta context; jobs are activated on app start.

## Gotchas
- `src/server.ts` does `sequelize.sync({ alter: true })` on startup — schema auto-alters; be careful with destructive changes in dev.
- `src/models/assosiation.ts` is imported by `server.ts` (side effects). Don’t remove or reorder without understanding relations.
- Redis is connected at module load time in `app.ts` (`await connectRedis()` at top level). Tests/mocks may need to account for this if importing app.
- Tests mock modules heavily (see `src/test/services/*.test.ts`); follow existing patterns when adding tests.
- Static uploads served from `uploads/` at `/uploads/*`. Certificate templates uploaded there (see routes/controllers).
- Optional modules present: `organizer`, `payments`, `faceCredential` model/associations exist — APIs wired in `app.ts` (`/organizer`, `/payments`).
