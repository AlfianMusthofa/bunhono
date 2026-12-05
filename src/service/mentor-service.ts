import { Op, type WhereOptions } from "sequelize";
import { Mentor } from "../models/mentor.model";
import { BadRequestError } from "../errors/BadRequestError";
import { saveImage } from "../utils/upload";
import { NotFoundError } from "../errors/NotFoundError";
import { Organizers } from "../models/organizers.model";

export const GetAllMentorsService = async (
  limit: number = 5,
  page: number = 1,
  search?: string,
  organizerId?: number,
) => {
  const offset = (page - 1) * limit;

  const where: WhereOptions = {};

  if (organizerId) {
    where.organizerId = organizerId;
  }

  if (search?.trim()) {
    const escaped = search.trim().replace(/[\\%_]/g, "\\$&");
    where.name = { [Op.like]: `%${escaped}%` };
  }

  const { rows, count } = await Mentor.findAndCountAll({
    where,
    limit,
    offset,
    order: [["createdAt", "DESC"]],
  });

  return {
    data: rows,
    meta: {
      total: count,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(count / limit)),
    },
  };
};

export const AddMentorService = async (
  name: string,
  position: string,
  bio: string,
  image: File | null,
  organizerId: number,
) => {
  let imagePath;

  if (!name || !position) {
    throw new BadRequestError("Name or position is required");
  }

  if (image && image.size > 0) {
    const uploaded = await saveImage(image);
    imagePath = uploaded.secure_url;
  }

  const mentor = await Mentor.create({
    name,
    position,
    bio,
    image: imagePath,
    organizerId,
  });

  return mentor;
};

export const AdminAddMentorService = async (
  adminUserId: number,
  organizerId: number | null,
  name: string,
  position: string,
  bio: string,
  image: File | null,
) => {
  const organizer = organizerId
    ? await Organizers.findByPk(organizerId)
    : await Organizers.findOne({ where: { ownerUserId: adminUserId } });

  if (!organizer) {
    throw new NotFoundError("Organizer not found");
  }

  return AddMentorService(name, position, bio, image, organizer.id);
};

export const UpdateMentorService = async (
  id: number,
  name?: string,
  position?: string,
  bio?: string,
  image?: File,
) => {
  const mentor = await Mentor.findByPk(id);
  if (!mentor) {
    throw new NotFoundError("Mentor not found!");
  }

  if (name) mentor.name = name;
  if (position) mentor.position = position;
  if (bio) mentor.bio = bio;

  if (image && image.size > 0) {
    const uploaded = await saveImage(image);
    mentor.image = uploaded.secure_url;
  }

  await mentor.save();

  return true;
};
