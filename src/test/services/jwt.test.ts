import { describe, expect, test } from "bun:test";
import {
  signRefreshToken,
  signToken,
  TokenError,
  verifyRefreshToken,
  verifyToken,
} from "../../utils/jwt";
import * as jwt from "jsonwebtoken";

const SECRET = process.env.JWT_SECRET!;
const ISSUER = process.env.JWT_ISSUER ?? "my-api";
const AUDIENCE = process.env.JWT_AUDIENCE ?? "my-app";

const codeOf = (fn: () => unknown) => {
  try {
    fn();
  } catch (err) {
    return err instanceof TokenError ? err.code : "other-error";
  }
  return null;
};

const forge = (secret: string, overrides: jwt.SignOptions = {}) =>
  jwt.sign({ typ: "access" }, secret, {
    algorithm: "HS256",
    issuer: ISSUER,
    audience: AUDIENCE,
    subject: "1",
    jwtid: "forged",
    expiresIn: "15m",
    ...overrides,
  });

describe("jwt", () => {
  test("sign lalu verify mengembalikan id, jti, exp", () => {
    const t = verifyToken(signToken({ id: 7 }));
    expect(t.id).toBe(7);
    expect(typeof t.jti).toBe("string");
    expect(typeof t.exp).toBe("number");
  });

  test("email dibawa jika diberikan", () => {
    expect(verifyToken(signToken({ id: 7, email: "a@b.com" })).email).toBe(
      "a@b.com",
    );
  });

  test("dua token untuk user yang sama berbeda (jti)", () => {
    expect(signToken({ id: 1 })).not.toBe(signToken({ id: 1 }));
  });

  test("refresh token ditolak sebagai access token, dan sebaliknya", () => {
    expect(codeOf(() => verifyToken(signRefreshToken({ id: 1 })))).toBe(
      "invalid",
    );
    expect(codeOf(() => verifyRefreshToken(signToken({ id: 1 })))).toBe(
      "invalid",
    );
  });

  test("token kedaluwarsa -> expired", () => {
    expect(codeOf(() => verifyToken(forge(SECRET, { expiresIn: -10 })))).toBe(
      "expired",
    );
  });

  test("secret salah -> invalid", () => {
    expect(
      codeOf(() => verifyToken(forge("secret-lain-yang-panjangnya-cukup-32+"))),
    ).toBe("invalid");
  });

  test("issuer dan audience salah -> invalid", () => {
    expect(
      codeOf(() => verifyToken(forge(SECRET, { issuer: "orang-lain" }))),
    ).toBe("invalid");
    expect(
      codeOf(() => verifyToken(forge(SECRET, { audience: "app-lain" }))),
    ).toBe("invalid");
  });

  test("algoritma 'none' ditolak", () => {
    const b64 = (o: object) =>
      Buffer.from(JSON.stringify(o)).toString("base64url");
    const none = `${b64({ alg: "none", typ: "JWT" })}.${b64({
      sub: "1",
      typ: "access",
      jti: "x",
      iss: ISSUER,
      aud: AUDIENCE,
      exp: Math.floor(Date.now() / 1000) + 600,
    })}.`;
    expect(codeOf(() => verifyToken(none))).toBe("invalid");
  });

  test("token tanpa typ/jti (format lama) ditolak", () => {
    const legacy = jwt.sign({ id: 1 }, SECRET, {
      algorithm: "HS256",
      expiresIn: "15m",
    });
    expect(codeOf(() => verifyToken(legacy))).toBe("invalid");
  });
});
