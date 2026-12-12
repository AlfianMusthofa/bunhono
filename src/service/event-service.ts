import { sequelize } from "../config/database";
import { Category } from "../models/category.model";
import { Event } from "../models/event.model";
import { EventStatus } from "../models/eventStatus.model";
import { Mentor } from "../models/mentor.model";
import { EventParticipantModel } from "../models/eventParticipant.model";
import { Op, Sequelize, UniqueConstraintError } from "sequelize";
import { saveImage } from "../utils/upload";
import { User } from "../models/user.model";
import { Certificate } from "../models/certificate.model";
import { generateSlug } from "../utils/slug";
import { BadRequestError } from "../errors/BadRequestError";
import { NotFoundError } from "../errors/NotFoundError";
import { Organizers } from "../models/organizers.model";
import { EventFAQ } from "../models/eventFaq.model";
import { Payment } from "../models/payment.model";
import { PaymentRequiredError } from "../errors/PaymentRequiredError";
import { EventHelper } from "../helper/event.helper";

interface EventProps {
  limit?: number;
  page?: number;
  id?: number;
  slug?: string;
}

type CreateEventInput = {
  title: string;
  description: string;
  location: string;
  meetingLink: string;
  locationType: string;
  priceType: string;
  price: number;
  startAtRaw: string;
  endAtRaw: string;
  mentorId: number;
  categoryId: number;
  statusId: number;
  capacity: number;
  image: File | null;
  organizerId: number;
};

const isHttpUrl = (value: string) => {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
};

type updateEventScope = {
  id: number;
  organizerId?: number;
  allowStatusChange: boolean;
};

type UpdateEventInput = {
  title?: string;
  description?: string;
  location?: string;
  meetingLink?: string;
  locationType?: string;
  priceType?: string;
  price?: number;
  startAtRaw?: string;
  endAtRaw?: string;
  mentorId?: number;
  categoryId?: number;
  statusId?: number;
  capacity?: number;
  image?: File | null;
};

export class EventService {
  static async getAllEventsFunction({
    limit = 10,
    page = 1,
    status,
    category,
    search,
    organizer,
  }: {
    limit?: number;
    page?: number;
    status?: string;
    category?: string;
    search?: string;
    organizer?: number;
  }) {
    const offset = (page - 1) * limit;

    const where: any = {};

    if (search?.trim()) {
      const escaped = search.trim().replace(/[\\%_]/g, "\\$&");
      where.title = { [Op.like]: `%${escaped}%` };
    }

    if (organizer) {
      where.organizerId = organizer;
    }

    if (category) {
      const categoryId = Number(category);
      if (!Number.isNaN(categoryId)) {
        where.categoryId = categoryId;
      }
    }

    if (organizer) {
      const organizerId = Number(organizer);
      if (!Number.isNaN(organizerId)) {
        where.organizerId = organizerId;
      }
    }

    const rows = await Event.findAll({
      where,
      include: [
        { model: Category, attributes: ["id", "name"] },
        { model: Mentor, attributes: ["id", "name"] },
        {
          model: EventStatus,
          as: "status",
          attributes: ["id", "code", "name"],
          ...(status && {
            where: { code: status },
            required: true,
          }),
        },
        {
          model: EventParticipantModel,
          attributes: [],
        },
        {
          model: Certificate,
          attributes: ["id", "templatePath", "createdAt"],
          where: {
            participantId: null,
          },
          required: false,
        },
      ],
      attributes: {
        include: [
          [
            Sequelize.fn(
              "COUNT",
              Sequelize.fn(
                "DISTINCT",
                Sequelize.col("EventParticipantModels.id"),
              ),
            ),
            "registered_count",
          ],
        ],
      },
      group: [
        "Event.id",
        "Category.id",
        "Mentor.id",
        "status.id",
        "Certificates.id",
      ],
      order: [["startAt", "DESC"]],
      limit,
      offset,
      subQuery: false,
    });

    const count = await Event.count({
      where,
      include: status
        ? [
            {
              model: EventStatus,
              as: "status",
              where: { code: status },
              required: true,
            },
          ]
        : [],
      distinct: true,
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

  static async getEventByIdFunction({ id }: EventProps) {
    const event = await Event.findByPk(id, {
      attributes: {
        include: [
          [
            sequelize.fn("COUNT", sequelize.col("EventParticipantModels.id")),
            "registered_count",
          ],
        ],
      },
      include: [
        {
          model: Category,
          attributes: ["name"],
        },
        {
          model: Mentor,
          attributes: ["name"],
        },
        {
          model: EventStatus,
          attributes: ["name"],
          as: "status",
        },
        {
          model: EventParticipantModel,
          attributes: ["id", "createdAt"],
          include: [
            {
              model: User,
              attributes: ["id", "name", "email"],
            },
          ],
        },
        {
          model: Certificate,
          attributes: ["templatePath"],
        },
      ],
      group: [
        "Event.id",
        "Category.id",
        "Mentor.id",
        "status.id",
        "EventParticipantModels.id",
        "EventParticipantModels->User.id",
        "Certificates.id",
      ],
    });

    return event;
  }

  static async getEventBySlugService({ slug }: EventProps) {
    const result = await Event.findOne({
      where: {
        slug,
      },
      include: [
        {
          model: Category,
          attributes: ["name"],
        },
        {
          model: Mentor,
          attributes: ["name", "bio", "position", "image"],
        },
        {
          model: Organizers,
          attributes: ["name", "slug", "image"],
        },
        {
          model: EventFAQ,
          attributes: ["id", "question", "answer"],
        },
      ],
    });

    if (!result) {
      return null;
    }

    const registeredCount = await EventParticipantModel.count({
      where: {
        eventId: result.id,
      },
    });

    return {
      ...result.toJSON(),
      registered_count: registeredCount,
    };
  }

  static async getEventMonthlyStats() {
    const start = new Date(new Date().getFullYear(), 0, 1); // Jan 1
    const end = new Date(new Date().getFullYear() + 1, 0, 1); // Jan 1 next year

    const data = await Event.findAll({
      attributes: [
        [Sequelize.fn("MONTH", Sequelize.col("createdAt")), "month"],
        [Sequelize.fn("COUNT", Sequelize.col("id")), "total"],
      ],
      where: {
        createdAt: {
          [Op.gte]: start,
          [Op.lt]: end,
        },
      },
      group: [Sequelize.fn("MONTH", Sequelize.col("createdAt"))],
      order: [[Sequelize.fn("MONTH", Sequelize.col("createdAt")), "ASC"]],
      raw: true,
    });

    return data;
  }

  static async getParticipantsMonthlyStats() {
    const start = new Date(new Date().getFullYear(), 0, 1);
    const end = new Date(new Date().getFullYear() + 1, 0, 1);

    const data = await EventParticipantModel.findAll({
      attributes: [
        [Sequelize.fn("MONTH", Sequelize.col("createdAt")), "month"],
        [Sequelize.fn("COUNT", Sequelize.col("id")), "total"],
      ],
      where: {
        createdAt: {
          [Op.gte]: start,
          [Op.lt]: end,
        },
      },
      group: [Sequelize.fn("MONTH", Sequelize.col("createdAt"))],
      order: [[Sequelize.fn("MONTH", Sequelize.col("createdAt")), "ASC"]],
      raw: true,
    });
    return data;
  }

  static async getUpcomingEvents({
    limit = 5,
    organizerId,
  }: {
    limit?: number;
    organizerId?: number;
  }) {
    const now = new Date();

    const where: any = {
      startAt: {
        [Op.gt]: now,
      },
    };

    if (organizerId !== undefined) {
      where.organizerId = organizerId;
    }

    const events = await Event.findAll({
      where,
      include: [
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

  static async joinEventService(
    userId: number,
    eventId: number,
    ticketCode: string,
  ) {
    const event = await Event.findByPk(eventId);
    if (!event) {
      throw new NotFoundError("Event not found!");
    }

    const existingParticipant = await EventParticipantModel.findOne({
      where: { userId, eventId },
    });
    if (existingParticipant) {
      return { participant: existingParticipant, created: false };
    }

    if (event.priceType === "paid") {
      const paidPayment = await Payment.findOne({
        where: { userId, eventId, status: "PAID" },
      });
      if (!paidPayment) {
        throw new PaymentRequiredError();
      }
    }

    try {
      const participant = await EventParticipantModel.create({
        userId,
        eventId,
        ticketCode,
      });
      return { participant, created: true };
    } catch (err) {
      if (err instanceof UniqueConstraintError) {
        const participant = await EventParticipantModel.findOne({
          where: { userId, eventId },
        });
        if (participant) return { participant, created: false };
        throw new BadRequestError("User already joined!");
      }
      throw err;
    }
  }

  static async CreateEventService(input: CreateEventInput) {
    const {
      title,
      description,
      location,
      meetingLink,
      locationType,
      priceType,
      price,
      startAtRaw,
      endAtRaw,
      mentorId,
      categoryId,
      statusId,
      capacity,
      image,
      organizerId,
    } = input;

    const slug = generateSlug(title);

    if (!title.trim()) throw new BadRequestError("Title is required!");

    if (!description.trim())
      throw new BadRequestError("Description is required!");

    if (!["offline", "online"].includes(locationType)) {
      throw new BadRequestError("Location type is required!");
    }

    if (!["free", "paid"].includes(priceType)) {
      throw new BadRequestError("Price type is required!");
    }

    if (locationType === "offline" && !location.trim()) {
      throw new BadRequestError("Location is required!");
    }

    if (locationType === "online" && !isHttpUrl(meetingLink)) {
      throw new BadRequestError("Meeting link must be a valid http(s) URL!");
    }

    if (priceType === "paid" && !(price > 0)) {
      throw new BadRequestError("Price must be greater than 0!");
    }

    if (!Number.isInteger(capacity) || capacity <= 0) {
      throw new BadRequestError("Capacity must be a positive number!");
    }

    const startAt = new Date(startAtRaw);
    const endAt = new Date(endAtRaw);
    if (isNaN(startAt.getTime()) || isNaN(endAt.getTime())) {
      throw new BadRequestError("Datetime is invalid!");
    }
    if (endAt <= startAt) {
      throw new BadRequestError("EndAt must be after StartAt!");
    }

    const mentor = await Mentor.findOne({
      where: { id: mentorId, organizerId },
    });
    if (!mentor)
      throw new BadRequestError("Mentor not found for this organizer!");

    const [category, status] = await Promise.all([
      Category.findByPk(categoryId),
      EventStatus.findByPk(statusId),
    ]);
    if (!category) throw new BadRequestError("Category not found!");
    if (!status) throw new BadRequestError("Status not found!");

    let imagePath: string | undefined;
    if (image && image.size > 0) {
      if (!image.type.startsWith("image/")) {
        throw new BadRequestError("File must be image!");
      }
      if (image.size > 2_000_000) {
        throw new BadRequestError("Image max size 2MB");
      }
      const uploaded = await saveImage(image);
      imagePath = uploaded.secure_url;
    }

    const event = await Event.create({
      title: title.trim(),
      description,
      startAt,
      endAt,
      locationType,
      location: locationType === "offline" ? location.trim() : null,
      meetingLink: locationType === "online" ? meetingLink : null,
      mentorId,
      categoryId,
      image: imagePath,
      slug,
      statusId,
      capacity,
      priceType,
      price: priceType === "paid" ? price : 0,
      organizerId,
    });

    return event;
  }

  static assertPositiveInt = (value: number, label: string) => {
    if (!Number.isInteger(value) || value <= 0) {
      throw new BadRequestError(`${label} is not valid!`);
    }
  };

  static async UpdateEventService(
    scope: updateEventScope,
    input: UpdateEventInput,
  ) {
    const event = await Event.findOne({
      where: {
        id: scope.id,
        ...(scope.organizerId ? { organizerId: scope.organizerId } : {}),
      },
    });

    if (!event) throw new NotFoundError("Event not found!");

    const updates: Record<string, unknown> = {};

    // --- teks ---
    if (input.title !== undefined) {
      if (!input.title.trim())
        throw new BadRequestError("Title cannot be empty!");
      updates.title = input.title.trim();
    }
    if (input.description !== undefined) {
      if (!input.description.trim()) {
        throw new BadRequestError("Description cannot be empty!");
      }
      updates.description = input.description;
    }

    // --- lokasi ---
    const locationType = input.locationType ?? event.locationType;
    if (!["offline", "online"].includes(locationType)) {
      throw new BadRequestError("Location type is not valid!");
    }
    if (locationType === "offline") {
      const location = (input.location ?? event.location ?? "").trim();
      if (!location) throw new BadRequestError("Location is required!");
      updates.location = location;
      updates.meetingLink = null;
    } else {
      const meetingLink = (input.meetingLink ?? event.meetingLink ?? "").trim();
      if (!isHttpUrl(meetingLink)) {
        throw new BadRequestError("Meeting link must be a valid http(s) URL!");
      }
      updates.meetingLink = meetingLink;
      updates.location = null;
    }
    updates.locationType = locationType;

    // --- harga ---
    const priceType = input.priceType ?? event.priceType;
    if (!["free", "paid"].includes(priceType)) {
      throw new BadRequestError("Price type is not valid!");
    }
    if (priceType === "paid") {
      const price = input.price ?? Number(event.price);
      if (!Number.isFinite(price) || price <= 0) {
        throw new BadRequestError("Price must be greater than 0!");
      }
      updates.price = price;
    } else {
      updates.price = 0;
    }
    updates.priceType = priceType;

    // --- tanggal ---
    const startAt = input.startAtRaw
      ? new Date(input.startAtRaw)
      : event.startAt;
    const endAt = input.endAtRaw ? new Date(input.endAtRaw) : event.endAt;
    if (
      isNaN(new Date(startAt).getTime()) ||
      isNaN(new Date(endAt).getTime())
    ) {
      throw new BadRequestError("Datetime is invalid!");
    }
    if (new Date(endAt) <= new Date(startAt)) {
      throw new BadRequestError("EndAt must be after StartAt!");
    }
    updates.startAt = startAt;
    updates.endAt = endAt;

    // --- relasi ---
    if (input.mentorId !== undefined) {
      EventService.assertPositiveInt(input.mentorId, "Mentor");
      const mentor = await Mentor.findOne({
        where: { id: input.mentorId, organizerId: event.organizerId },
      });
      if (!mentor)
        throw new BadRequestError("Mentor not found for this organizer!");
      updates.mentorId = input.mentorId;
    }
    if (input.categoryId !== undefined) {
      EventService.assertPositiveInt(input.categoryId, "Category");
      if (!(await Category.findByPk(input.categoryId))) {
        throw new BadRequestError("Category not found!");
      }
      updates.categoryId = input.categoryId;
    }
    if (input.statusId !== undefined && scope.allowStatusChange) {
      EventService.assertPositiveInt(input.statusId, "Status");
      if (!(await EventStatus.findByPk(input.statusId))) {
        throw new BadRequestError("Status not found!");
      }
      updates.statusId = input.statusId;
    }

    // --- kapasitas ---
    if (input.capacity !== undefined) {
      EventService.assertPositiveInt(input.capacity, "Capacity");
      const registered = await EventParticipantModel.count({
        where: { eventId: event.id },
      });
      if (input.capacity < registered) {
        throw new BadRequestError(
          `Capacity cannot be lower than registered participants (${registered})`,
        );
      }
      updates.capacity = input.capacity;
    }

    if (input.image && input.image.size > 0) {
      updates.image = await EventHelper.uploadEventImage(input.image);
    }

    await event.update(updates);
    return event;
  }
}
