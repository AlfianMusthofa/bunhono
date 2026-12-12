import { Op, Transaction } from "sequelize";
import { Organizers } from "../models/organizers.model";
import { Event } from "../models/event.model";
import { Category } from "../models/category.model";
import { EventStatus } from "../models/eventStatus.model";
import { Mentor } from "../models/mentor.model";
import { sequelize } from "../config/database";
import { OrganizerFollower } from "../models/organizerFollowers.model";
import { AppError } from "../utils/appError";
import { generateSlug } from "../utils/slug";
import { randomBytes } from "crypto";
import { ConflictError } from "../errors/ConflicError";

export class OrganizerService {
  static async getAllOrganizerFunc({
    limit = 10,
    page = 1,
    search,
  }: {
    search?: string;
    limit?: number;
    page?: number;
  }) {
    const offset = (page - 1) * limit;
    const where: any = {};

    if (search) {
      where.name = {
        [Op.like]: `%${search}%`,
      };
    }

    const rows = await Organizers.findAll({
      where,
      include: [
        {
          model: Event,
        },
      ],
      limit,
      offset,
      subQuery: false,
    });

    const count = await Organizers.count({
      where,
    });

    const totalPages = Math.ceil(count / limit);

    return {
      rows,
      count,
      page,
      limit,
      totalPages,
    };
  }

  static async getOrganizerBySlugService({ slug }: any) {
    const result = await Organizers.findOne({
      where: { slug },
      include: {
        model: Event,
      },
    });

    if (!result) {
      return null;
    }

    const total_events = await Event.count({
      where: {
        organizerId: result.id,
      },
    });

    return {
      ...result.toJSON(),
      total_events,
    };
  }

  static async getUpcomingEvents({
    limit = 5,
    organizerSlug,
  }: {
    limit?: number;
    organizerSlug?: string;
  }) {
    const now = new Date();

    const events = await Event.findAll({
      where: {
        startAt: {
          [Op.gt]: now,
        },
      },
      include: [
        {
          model: Organizers,
          ...(organizerSlug && {
            where: {
              slug: organizerSlug,
            },
            required: true,
          }),
        },
        {
          model: Category,
          attributes: ["id", "name"],
        },
        {
          model: Mentor,
          attributes: ["id", "name"],
        },
        {
          model: EventStatus,
          as: "status",
          attributes: ["id", "code", "name"],
          where: {
            code: {
              [Op.notIn]: ["ended", "cancelled"],
            },
          },
          required: true,
        },
      ],
      order: [["startAt", "ASC"]],
      limit,
    });

    return events;
  }

  private static async assertOrganizerExists(
    organizerId: number,
    transaction?: Transaction,
  ) {
    const organizer = await Organizers.findByPk(organizerId, {
      attributes: ["id", "ownerUserId"],
      transaction,
    });
    if (!organizer) throw new AppError("Organizer not found", 404);
    return organizer;
  }

  static async followOrganizer(userId: number, organizerId: number) {
    return sequelize.transaction(async (t) => {
      const organizer = await Organizers.findByPk(organizerId, {
        transaction: t,
      });
      if (!organizer) throw new Error("ORGANIZER_NOT_FOUND");

      if (organizer.ownerUserId === userId)
        throw new Error("CANNOT_FOLLOW_SELF");

      const [, created] = await OrganizerFollower.findOrCreate({
        where: { userId, organizerId },
        transaction: t,
      });

      if (created) {
        await Organizers.increment("followers", {
          by: 1,
          where: { id: organizerId },
          transaction: t,
        });
      }
      return { following: true };
    });
  }

  static async unfollowOrganizer(userId: number, organizerId: number) {
    return sequelize.transaction(async (t) => {
      await this.assertOrganizerExists(organizerId, t);

      const deleted = await OrganizerFollower.destroy({
        where: { userId, organizerId },
        transaction: t,
      });

      if (deleted > 0) {
        await Organizers.decrement("followers", {
          by: 1,
          where: { id: organizerId },
          transaction: t,
        });
      }
      return { following: false };
    });
  }

  static async isFollowing(userId: number, organizerId: number) {
    await this.assertOrganizerExists(organizerId);

    const row = await OrganizerFollower.findOne({
      where: { userId, organizerId },
      attributes: ["id"],
    });
    return !!row;
  }

  static generateUniqueOrganizerSlug = async (
    name: string,
    transaction: Transaction,
  ) => {
    const base = generateSlug(name) || "organizer";
    let slug = base;

    for (let attempt = 0; attempt < 5; attempt++) {
      const exists = await Organizers.findOne({
        where: { slug },
        attributes: ["id"],
        transaction,
      });
      if (!exists) return slug;
      slug = `${base}-${randomBytes(2).toString("hex")}`;
    }

    throw new ConflictError(
      "Could not generate a unique organizer URL, try another name",
    );
  };

  static async createProfile(
    input: { ownerUserId: number; name: string; email: string; phone: string },
    transaction: Transaction,
  ) {
    return Organizers.create(
      {
        name: input.name,
        slug: await OrganizerService.generateUniqueOrganizerSlug(
          input.name,
          transaction,
        ),
        email: input.email,
        phone: input.phone,
        ownerUserId: input.ownerUserId,
        status: "active",
      },
      { transaction },
    );
  }
}
