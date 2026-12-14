import type { Context } from "hono";
import {
  getAllUsers,
  getSingleUserById,
  UpdateUserByIdService,
  UpdateUserService,
  UserEventHistoryService,
} from "../service/user-service";

import { BadRequestError } from "../errors/BadRequestError";

const asString = (v: FormDataEntryValue | null) =>
  typeof v === "string" ? v : undefined;

const asFile = (v: FormDataEntryValue | null) =>
  v instanceof File && v.size > 0 ? v : undefined;

const toId = (v: string | undefined) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1) throw new BadRequestError("Invalid Id");
  return n;
};

export const getUser = async (c: Context) => {
  const search = c.req.query("search");
  const page = Number(c.req.query("page")) || 1;
  const limit = Number(c.req.query("limit")) || 10;
  const roleParam = c.req.query("role");

  if (roleParam && roleParam !== "user" && roleParam !== "organizer") {
    return c.json({ message: "Role harus user atau organizer" }, 400);
  }

  const users = await getAllUsers(
    search,
    page,
    limit,
    roleParam as "user" | "organizer" | undefined,
  );

  return c.json(users);
};

export const getUserById = async (c: Context) => {
  const userId = Number(c.req.param("id"));
  const user = await getSingleUserById(userId);

  if (!user) {
    return c.json({ message: " User not found!" }, 404);
  }

  return c.json(user);
};

export const updateMe = async (c: Context) => {
  const authUser = c.get("user") as { id: number };
  const form = await c.req.formData();

  const user = await UpdateUserService(
    authUser.id,
    asString(form.get("name")),
    asString(form.get("email")),
    asString(form.get("password")),
    asFile(form.get("image")),
    asString(form.get("currentPassword")),
  );

  return c.json({ message: "User has been updated", user });
};

export const userEventHistory = async (c: Context) => {
  const authUser = c.get("user") as { id: number };
  const page = Number(c.req.query("page")) || 1;
  const limit = Number(c.req.query("limit")) || 10;
  const search = c.req.query("search");

  return c.json(
    await UserEventHistoryService(search, page, limit, authUser.id),
  );
};
