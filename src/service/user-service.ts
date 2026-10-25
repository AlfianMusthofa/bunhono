import bcrypt from "bcryptjs";
import { Event } from "../models/event.model";
import { User } from "../models/user.model";
import { Op } from "sequelize";
import { EventStatus } from "../models/eventStatus.model";
import { Certificate } from "../models/certificate.model";
import { saveImage } from "../utils/upload";
import { NotFoundError } from "../errors/NotFoundError";
import { BadRequestError } from "../errors/BadRequestError";
import { EventParticipantModel } from "../models/eventParticipant.model";
import { Review } from "../models/review.model";
import { getCache, setCache } from "../utils/redisCache";
import { deleteCacheByPattern } from "../config/redis";

export const getAllUsers = async (
  search?: string,
  page: number = 1,
  limit: number = 10,
) => {
  const cacheKey = `users:${search ?? ""}:${page}:${limit}`;

  const cached = await getCache(cacheKey);

  if (cached) {
    console.log("USER CACHE HIT");
    return cached;
  }

  console.log("USER CACHE MISS");

  const offset = (page - 1) * limit;

  const where = search
    ? {
        [Op.or]: [
          { name: { [Op.like]: `%${search}%` } },
          { email: { [Op.like]: `%${search}%` } },
        ],
      }
    : {};

  const { rows, count } = await User.findAndCountAll({
    where,
    limit,
    offset,
    order: [["createdAt", "DESC"]],
  });

  const result = {
    data: rows,
    meta: {
      total: count,
      page,
      limit,
      totalPages: Math.ceil(count / limit),
    },
  };

  await setCache(cacheKey, result, 60);
  return result;
};

export const getSingleUserById = async (id: number) => {
  return User.findByPk(id, {
    attributes: ["id", "name", "email", "image"],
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
  page: number = 1,
  limit: number = 10,
  id?: number,
) => {
  const offset = (page - 1) * limit;
  const where = search
    ? {
        title: {
          [Op.like]: `%${search}%`,
        },
      }
    : {};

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

export const UpdateUserService = async (
  id?: number,
  name?: string,
  email?: string,
  password?: string,
  image?: File,
) => {
  if (!id || isNaN(id)) {
    throw new BadRequestError("Invalid Id");
  }

  const user = await User.findByPk(id);

  if (!user) {
    throw new NotFoundError("User not found!");
  }

  if (name) user.name = name;
  if (email) user.email = email;

  if (password) {
    const hashedPassword = await bcrypt.hash(password, 10);
    user.password = hashedPassword;
  }

  if (image && image.size > 0) {
    const uploaded = await saveImage(image);
    user.image = uploaded.secure_url;
  }

  await user.save();

  await deleteCacheByPattern("users:*");

  return user;
};

export const RegisterUserServive = async (
  name: string,
  email: string,
  password: string,
) => {
  const hashedPassword = await bcrypt.hash(password, 10);
  const existingEmail = await User.findOne({
    where: { email },
  });
  if (existingEmail) {
    throw new BadRequestError("Email already exist");
  }
  const user = await User.create({
    name,
    email,
    password: hashedPassword,
  });

  await deleteCacheByPattern("users:*");

  return user;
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
