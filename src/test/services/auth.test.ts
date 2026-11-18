import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  mock,
  test,
} from "bun:test";
import type { Hono } from "hono";

if (!/test/i.test(process.env.DB_NAME ?? "")) {
  throw new Error(
    "DB_NAME harus mengandung 'test' (lihat .env.test). Tes dibatalkan.",
  );
}

const OTP = "123456";
const sentResets: { to: string; link: string }[] = [];
mock.module("../service/OTPService", () => ({
  generateOTP: () => OTP,
  sendOTP: async () => {},
  sendPasswordResetEmail: async (to: string, link: string) => {
    sentResets.push({ to, link });
  },
}));

let app: Hono;
let sequelize: typeof import("../../config/database").sequelize;
let redis: typeof import("../../config/redis");
let PasswordResetToken: typeof import("../../models/passwordResetToken.model").PasswordResetToken;

beforeAll(async () => {
  const database = await import("../../config/database");
  redis = await import("../../config/redis");
  await import("../../models/assosiation");
  PasswordResetToken = (await import("../../models/passwordResetToken.model"))
    .PasswordResetToken;
  sequelize = database.sequelize;
  app = (await import("../../app")).default;

  await database.connectDb();
  await redis.connectRedis();
  await sequelize.sync({ force: true }); // database tes dikosongkan
});

afterAll(async () => {
  await redis.default.quit();
  await sequelize.close();
});

beforeEach(async () => {
  sentResets.length = 0;
  // semua request tes berasal dari "IP yang sama", jadi reset counter tiap tes
  await redis.deleteCacheByPattern("rate-limit:*");
});

// ---------- helper ----------
const PASSWORD = "Password123!";
let counter = 0;
const newEmail = () => `user${Date.now()}_${counter++}@example.com`;

type Session = {
  accessToken: string;
  refreshToken: string;
  user: { id: number; email: string };
};

const call = (
  path: string,
  init: RequestInit & { json?: unknown; token?: string } = {},
) => {
  const { json, token, headers, ...rest } = init;
  return app.request(path, {
    ...rest,
    headers: {
      ...(json !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...((headers as Record<string, string> | undefined) ?? {}),
    },
    body:
      json !== undefined
        ? JSON.stringify(json)
        : (rest.body as BodyInit | undefined),
  });
};

const post = (
  path: string,
  json: unknown,
  extra: RequestInit & { token?: string } = {},
) => call(path, { method: "POST", json, ...extra });

const get = (path: string, token?: string, headers?: Record<string, string>) =>
  call(path, { method: "GET", token, headers });

const register = async (
  email = newEmail(),
  password = PASSWORD,
): Promise<Session> => {
  expect((await post("/auth/send-otp", { email })).status).toBe(200);
  const res = await post("/auth/verify-otp", {
    name: "Test User",
    email,
    password,
    otp: OTP,
  });
  expect(res.status).toBe(201);
  return (await res.json()) as Session;
};

const login = (email: string, password: string) =>
  post("/auth/login", { email, password });

const waitFor = async (cond: () => boolean, ms = 2000) => {
  const start = Date.now();
  while (!cond()) {
    if (Date.now() - start > ms) throw new Error("waitFor timeout");
    await Bun.sleep(25);
  }
};

// ---------- registrasi OTP ----------
describe("registrasi via OTP", () => {
  test("berhasil, mengembalikan token dan user tanpa password", async () => {
    const s = await register();
    expect(s.accessToken).toBeTruthy();
    expect(s.refreshToken).toBeTruthy();
    expect((s.user as Record<string, unknown>).password).toBeUndefined();
  });

  test("OTP salah ditolak, lalu dibatasi setelah 5 percobaan", async () => {
    const email = newEmail();
    await post("/auth/send-otp", { email });
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      const res = await post("/auth/verify-otp", {
        name: "X User",
        email,
        password: PASSWORD,
        otp: "000000",
      });
      statuses.push(res.status);
    }
    expect(statuses.slice(0, 5).every((s) => s === 400)).toBe(true);
    expect(statuses[5]).toBe(429);
  });

  test("kirim OTP dua kali beruntun -> yang kedua 429 (cooldown)", async () => {
    const email = newEmail();
    expect((await post("/auth/send-otp", { email })).status).toBe(200);
    expect((await post("/auth/send-otp", { email })).status).toBe(429);
  });

  test("OTP tidak bisa dipakai dua kali", async () => {
    const email = newEmail();
    await register(email);
    const again = await post("/auth/verify-otp", {
      name: "Dua",
      email,
      password: PASSWORD,
      otp: OTP,
    });
    expect(again.status).not.toBe(201);
  });
});

// ---------- login ----------
describe("login", () => {
  test("berhasil", async () => {
    const s = await register();
    const res = await login(s.user.email, PASSWORD);
    expect(res.status).toBe(200);
  });

  test("email tidak terdaftar dan password salah -> respons identik", async () => {
    const s = await register();
    const wrongPw = await login(s.user.email, "SalahBanget1!");
    const noUser = await login(newEmail(), "SalahBanget1!");
    expect(wrongPw.status).toBe(401);
    expect(noUser.status).toBe(401);
    expect(await wrongPw.json()).toEqual(await noUser.json());
  });

  test("rate limit login: percobaan ke-6 -> 429 dengan Retry-After", async () => {
    let last!: Response;
    for (let i = 0; i < 6; i++) last = await login(newEmail(), "x");
    expect(last.status).toBe(429);
    expect(Number(last.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);
  });

  test("memalsukan X-Forwarded-For tidak melewati rate limit", async () => {
    const statuses: number[] = [];
    for (let i = 1; i <= 6; i++) {
      const res = await post(
        "/auth/login",
        { email: newEmail(), password: "x" },
        {
          headers: { "X-Forwarded-For": `10.0.0.${i}` },
        },
      );
      statuses.push(res.status);
    }
    expect(statuses[5]).toBe(429);
  });
});

// ---------- middleware ----------
describe("authMiddleware", () => {
  test("/auth/me dengan access token valid -> 200 tanpa password", async () => {
    const s = await register();
    const res = await get("/auth/me", s.accessToken);
    expect(res.status).toBe(200);
    expect(
      ((await res.json()) as Record<string, unknown>).password,
    ).toBeUndefined();
  });

  test("tanpa token, skema salah, token sampah, token dirusak -> 401", async () => {
    const s = await register();
    expect((await get("/auth/me")).status).toBe(401);
    expect(
      (await get("/auth/me", undefined, { Authorization: "Basic abc" })).status,
    ).toBe(401);
    expect((await get("/auth/me", "bukan.token.valid")).status).toBe(401);
    const tampered =
      s.accessToken.slice(0, -2) + (s.accessToken.endsWith("A") ? "BB" : "AA");
    expect((await get("/auth/me", tampered)).status).toBe(401);
  });

  test("refresh token dipakai sebagai access token -> 401", async () => {
    const s = await register();
    expect((await get("/auth/me", s.refreshToken)).status).toBe(401);
  });
});

// ---------- refresh & logout ----------
describe("refresh token", () => {
  test("rotation: token baru berbeda, token lama tidak bisa dipakai lagi", async () => {
    const s = await register();

    const r1 = await post("/auth/refresh", { refreshToken: s.refreshToken });
    expect(r1.status).toBe(200);
    const t2 = (await r1.json()) as {
      accessToken: string;
      refreshToken: string;
    };
    expect(t2.refreshToken).not.toBe(s.refreshToken);
    expect((await get("/auth/me", t2.accessToken)).status).toBe(200);

    expect(
      (await post("/auth/refresh", { refreshToken: s.refreshToken })).status,
    ).toBe(401);
    expect(
      (await post("/auth/refresh", { refreshToken: t2.refreshToken })).status,
    ).toBe(200);
  });

  test("dua refresh bersamaan dengan token yang sama: hanya satu berhasil", async () => {
    const s = await register();
    const results = await Promise.all([
      post("/auth/refresh", { refreshToken: s.refreshToken }),
      post("/auth/refresh", { refreshToken: s.refreshToken }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 401]);
  });

  test("access token ditolak di /auth/refresh, dan body kosong -> 401", async () => {
    const s = await register();
    expect(
      (await post("/auth/refresh", { refreshToken: s.accessToken })).status,
    ).toBe(401);
    expect((await post("/auth/refresh", {})).status).toBe(401);
  });

  test("logout hanya dengan refresh token (tanpa Authorization), lalu token mati", async () => {
    const s = await register();
    expect(
      (await post("/auth/logout", { refreshToken: s.refreshToken })).status,
    ).toBe(200);
    expect(
      (await post("/auth/refresh", { refreshToken: s.refreshToken })).status,
    ).toBe(401);
  });
});

// ---------- ganti password ----------
describe("ganti password lewat PATCH /users/me", () => {
  const patchMe = (token: string, form: FormData) =>
    app.request("/users/me", {
      method: "PATCH",
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });

  test("wajib password lama; berhasil mencabut semua sesi", async () => {
    const s = await register();
    const form = new FormData();
    form.set("password", "PasswordBaru456!");

    expect((await patchMe(s.accessToken, form)).status).toBe(400); // tanpa currentPassword

    form.set("currentPassword", "SalahBanget1!");
    expect((await patchMe(s.accessToken, form)).status).toBe(400); // password lama salah

    form.set("currentPassword", PASSWORD);
    expect((await patchMe(s.accessToken, form)).status).toBe(200);

    expect(
      (await post("/auth/refresh", { refreshToken: s.refreshToken })).status,
    ).toBe(401);
    expect((await login(s.user.email, "PasswordBaru456!")).status).toBe(200);
    expect((await login(s.user.email, PASSWORD)).status).toBe(401);
  });

  test("PATCH /users/:id lama tidak lagi bisa dipakai tanpa login", async () => {
    const s = await register();
    const res = await app.request(`/users/${s.user.id}`, {
      method: "PATCH",
      body: new FormData(),
    });
    expect([401, 404, 405]).toContain(res.status);
  });
});

// ---------- lupa password ----------
describe("lupa password", () => {
  test("respons sama untuk email terdaftar dan tidak terdaftar", async () => {
    const s = await register();
    const known = await post("/auth/forgot-password", { email: s.user.email });
    const unknown = await post("/auth/forgot-password", { email: newEmail() });
    expect(known.status).toBe(200);
    expect(unknown.status).toBe(200);
    expect(await known.json()).toEqual(await unknown.json());

    await waitFor(() => sentResets.length > 0);
    expect(sentResets).toHaveLength(1); // hanya email terdaftar yang dikirimi
    expect(sentResets[0].to).toBe(s.user.email);
  });

  test("alur lengkap: reset berhasil, token sekali pakai, sesi lama dicabut", async () => {
    const s = await register();
    await post("/auth/forgot-password", { email: s.user.email });
    await waitFor(() => sentResets.length > 0);

    const token = new URL(sentResets[0].link).searchParams.get("token")!;
    expect(token.length).toBeGreaterThanOrEqual(32);

    const body = { token, password: "ResetBaru789!" };
    expect((await post("/auth/reset-password", body)).status).toBe(200);
    expect((await post("/auth/reset-password", body)).status).toBe(400); // sekali pakai

    expect(
      (await post("/auth/refresh", { refreshToken: s.refreshToken })).status,
    ).toBe(401);
    expect((await login(s.user.email, "ResetBaru789!")).status).toBe(200);
    expect((await login(s.user.email, PASSWORD)).status).toBe(401);
  });

  test("token kedaluwarsa dan token acak ditolak", async () => {
    const s = await register();
    await post("/auth/forgot-password", { email: s.user.email });
    await waitFor(() => sentResets.length > 0);
    const token = new URL(sentResets[0].link).searchParams.get("token")!;

    await PasswordResetToken.update(
      { expiresAt: new Date(Date.now() - 1000) },
      { where: { userId: s.user.id } },
    );
    expect(
      (await post("/auth/reset-password", { token, password: "ResetBaru789!" }))
        .status,
    ).toBe(400);
    expect(
      (
        await post("/auth/reset-password", {
          token: "x".repeat(43),
          password: "ResetBaru789!",
        })
      ).status,
    ).toBe(400);
  });

  test("permintaan baru membatalkan token lama", async () => {
    const s = await register();
    await post("/auth/forgot-password", { email: s.user.email });
    await waitFor(() => sentResets.length === 1);
    await post("/auth/forgot-password", { email: s.user.email });
    await waitFor(() => sentResets.length === 2);

    const [first, second] = sentResets.map(
      (r) => new URL(r.link).searchParams.get("token")!,
    );
    expect(
      (
        await post("/auth/reset-password", {
          token: first,
          password: "ResetBaru789!",
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await post("/auth/reset-password", {
          token: second,
          password: "ResetBaru789!",
        })
      ).status,
    ).toBe(200);
  });
});
