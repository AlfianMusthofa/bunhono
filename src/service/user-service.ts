import bcrypt from "bcryptjs";
import { Event } from "../models/event.model";
import { User } from "../models/user.model";
import {
  Op,
  UniqueConstraintError,
  type Transaction,
  type WhereOptions,
} from "sequelize";
import { EventStatus } from "../models/eventStatus.model";
import { Certificate } from "../models/certificate.model";
import { saveImage } from "../utils/upload";
import { NotFoundError } from "../errors/NotFoundError";
import { BadRequestError } from "../errors/BadRequestError";
import { EventParticipantModel } from "../models/eventParticipant.model";
import { getCache, setCache } from "../utils/redisCache";
import { deleteCacheByPattern } from "../config/redis";
import { RefreshToken } from "../models/refreshToken.model";
import { PasswordResetToken } from "../models/passwordResetToken.model";

export const BCRYPT_COST = 10;
const MAX_LIMIT = 50;

const clampPagination = (page: unknown, limit: unknown) => ({
  page: Math.max(1, Math.floor(Number(page)) || 1),
  limit: Math.min(MAX_LIMIT, Math.max(1, Math.floor(Number(limit)) || 10)),
});

const escapeLike = (s: string) => s.replace(/[\\%_]/g, "\\$&");

const validatePassword = (password: string) => {
  if (password.length < 8 || Buffer.byteLength(password) > 72) {
    throw new BadRequestError("Password must be 8-72 characters");
  }
};

type UserRoleFilter = "user" | "organizer";

export const getAllUsers = async (
  search?: string,
  pageInput: number = 1,
  limitInput: number = 10,
  role?: UserRoleFilter,
) => {
  const { page, limit } = clampPagination(pageInput, limitInput);
  const q = search?.trim().slice(0, 100) || undefined;
  const cacheKey = `users:${q ?? ""}:${role ?? "all"}:${page}:${limit}`;

  const cached = await getCache(cacheKey);
  if (cached) return cached;

  const offset = (page - 1) * limit;

  const where: WhereOptions = {
    ...(role ? { role } : {}),
    ...(q
      ? {
          [Op.or]: [
            { name: { [Op.like]: `%${escapeLike(q)}%` } },
            { email: { [Op.like]: `%${escapeLike(q)}%` } },
          ],
        }
      : {}),
  };

  const { rows, count } = await User.findAndCountAll({
    attributes: ["id", "name", "email", "image", "createdAt"],
    where,
    limit,
    offset,
    order: [["createdAt", "DESC"]],
  });

  const result = {
    data: rows,
    meta: { total: count, page, limit, totalPages: Math.ceil(count / limit) },
  };

  await setCache(cacheKey, result, 60);
  return result;
};

export const getSingleUserById = async (id: number) => {
  return User.findByPk(id, {
    attributes: ["id", "name", "image"],
    include: [
      {
        model: Event,
        attributes: ["id", "title", "location"],
        through: { attributes: [] },
      },
    ],
  });
};

export const UserEventHistoryService = async (
  search?: string,
  pageInput: number = 1,
  limitInput: number = 10,
  id?: number,
) => {
  const { page, limit } = clampPagination(pageInput, limitInput);
  const offset = (page - 1) * limit;
  const q = search?.trim().slice(0, 100);
  const where = q ? { title: { [Op.like]: `%${escapeLike(q)}%` } } : {};

  if (!id || isNaN(id)) {
    throw new BadRequestError("Invalid Id!");
  }

  const user = await User.findByPk(id, {
    attributes: ["id", "name", "image"],
  });

  if (!user) {
    throw new NotFoundError("User not found!");
  }

  const { rows, count } = await Event.findAndCountAll({
    distinct: true,
    include: [
      {
        model: User,
        where: { id: id },
        attributes: [],
        through: { attributes: [] },
      },
      {
        model: EventStatus,
        attributes: ["name"],
        as: "status",
      },
      {
        model: Certificate,
        attributes: ["id", "templatePath"],
        where: {
          participantId: null,
        },
        required: false,
      },
      {
        model: EventParticipantModel,
        where: { userId: id },
        attributes: ["ticketCode", "createdAt"],
        include: [
          {
            model: Certificate,
            attributes: ["id", "templatePath"],
            required: false,
          },
        ],
      },
    ],
    where,
    limit,
    offset,
    order: [["createdAt", "DESC"]],
  });
  const totalPage = Math.ceil(count / limit);

  const totalCertificates = await Certificate.count({
    include: [
      {
        model: EventParticipantModel,
        where: { userId: id },
        attributes: [],
      },
    ],
  });

  return {
    user: {
      id: user?.id,
      name: user?.name,
      image: user?.image,
    },
    data: rows,
    meta: {
      total: count,
      page,
      limit,
      totalPage,
      totalCertificates,
    },
  };
};

type UpdateInput = {
  name?: string;
  email?: string;
  password?: string;
  currentPassword?: string;
  image?: File;
};

const updateUser = async (
  id: number,
  input: UpdateInput,
  requireCurrentPassword: boolean,
) => {
  if (!Number.isInteger(id) || id < 1) throw new BadRequestError("Invalid Id");

  const user = await User.findByPk(id);
  if (!user) throw new NotFoundError("User not found!");

  const { name, email, password, currentPassword, image } = input;

  if (name?.trim()) user.name = name.trim();

  if (email) {
    const normalized = email.trim().toLowerCase();
    if (normalized !== user.email) {
      if (await User.findOne({ where: { email: normalized } })) {
        throw new BadRequestError("Email already exist");
      }
      user.email = normalized;
    }
  }

  let passwordChanged = false;
  if (password) {
    validatePassword(password);
    if (requireCurrentPassword) {
      const ok =
        !!currentPassword &&
        (await bcrypt.compare(currentPassword, user.password));
      if (!ok) throw new BadRequestError("Current password is incorrect");
    }
    user.password = await bcrypt.hash(password, BCRYPT_COST);
    passwordChanged = true;
  }

  if (image && image.size > 0) {
    const uploaded = await saveImage(image);
    user.image = uploaded.secure_url;
  }

  await user.save();

  if (passwordChanged) {
    await RefreshToken.destroy({ where: { userId: user.id } });
    await PasswordResetToken.destroy({ where: { userId: user.id } });
  }

  await deleteCacheByPattern("users:*");

  return { id: user.id, name: user.name, email: user.email, image: user.image };
};

export const UpdateUserService = (
  id?: number,
  name?: string,
  email?: string,
  password?: string,
  image?: File,
  currentPassword?: string,
) =>
  updateUser(
    Number(id),
    { name, email, password, currentPassword, image },
    true,
  );

export const RegisterUserServive = async (
  name: string,
  email: string,
  password: string,
  transaction?: Transaction,
  role: "user" | "organizer" = "user",
) => {
  const normalized = email.trim().toLowerCase();

  if (await User.findOne({ where: { email: normalized }, transaction })) {
    throw new BadRequestError("Email already exist");
  }

  const hashedPassword = await bcrypt.hash(password, BCRYPT_COST);

  try {
    const user = await User.create(
      {
        name: name.trim(),
        email: normalized,
        password: hashedPassword,
        role,
      },
      { transaction },
    );

    const invalidateUserCache = async () => {
      try {
        await deleteCacheByPattern("users:*");
      } catch (error) {
        console.error("Failed to invalidate users cache", error);
      }
    };

    if (transaction) transaction.afterCommit(invalidateUserCache);
    else await invalidateUserCache();

    return user;
  } catch (err) {
    if (err instanceof UniqueConstraintError) {
      throw new BadRequestError("Email already exist");
    }
    throw err;
  }
};

export const UpdateUserByIdService = async (
  id: number,
  name: string,
  email: string,
  password: string,
  image: File,
) => {
  const user = await User.findByPk(id);
  if (!user) {
    throw new NotFoundError("User not found!");
  }

  const hashedPassword = await bcrypt.hash(password, 10);
  if (name) user.name = name;
  if (email) user.email = email;
  if (password) user.password = hashedPassword;
  if (image && image.size > 0) {
    const upload = await saveImage(image);
    user.image = upload.secure_url;
  }
  await user.save();

  await deleteCacheByPattern("users:*");

  return true;
};
