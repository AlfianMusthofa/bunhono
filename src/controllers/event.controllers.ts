import type { Context } from "hono";
import { Event } from "../models/event.model";
import { EventParticipantModel } from "../models/eventParticipant.model";
import { nanoid } from "nanoid";
import QRCode from "qrcode";
import { SendTicketEmail } from "../utils/SendTicketEmail";
import { EventService } from "../service/event-service";
import { ApiError } from "../errors/ApiError";
import { formatEventList, parseEventQuery } from "../helper/eventParsingQuery";
import { parseEventForm, text } from "../helper/eventParsingForm";
import { Organizers } from "../models/organizers.model";
import { BadRequestError } from "../errors/BadRequestError";
import { NotFoundError } from "../errors/NotFoundError";
import { EventHelper } from "../helper/event.helper";
import { User } from "../models/user.model";

export class EventContoller {
  static async getAllEvents(c: Context) {
    const limit = Number(c.req.query("limit")) || 10;
    const page = Number(c.req.query("page")) || 1;
    const status = c.req.query("status");
    const category = c.req.query("category");
    const search = c.req.query("search");
    const organizer = Number(c.req.query("organizerId"));

    const result = await EventService.getAllEventsFunction({
      limit,
      page,
      status,
      category,
      search,
      organizer,
    });

    return c.json({
      data: result.rows,
      meta: {
        total: result.count,
        page: result.page,
        limit: result.limit,
        totalPages: result.totalPages,
      },
    });
  }

  static async getAdminEvents(c: Context) {
    const organizerId = Number(c.req.query("organizerId"));

    const result = await EventService.getAllEventsFunction({
      ...parseEventQuery(c),
      organizer:
        Number.isInteger(organizerId) && organizerId > 0
          ? organizerId
          : undefined,
    });

    return c.json(formatEventList(result));
  }

  static async getOrganizerEvents(c: Context) {
    const organizer = c.get("organizer");

    const result = await EventService.getAllEventsFunction({
      ...parseEventQuery(c),
      organizer: organizer.id,
    });

    return c.json(formatEventList(result));
  }

  static async createEvent(c: Context) {
    const organizer = c.get("organizer");
    const formData = await c.req.formData();

    const event = await EventService.CreateEventService({
      ...parseEventForm(formData),
      organizerId: organizer.id,
    });

    return c.json({ message: "Event created", event }, 201);
  }

  static async adminCreateEvent(c: Context) {
    const user = c.get("user");
    const formData = await c.req.formData();
    const rawOrganizerId = text(formData, "organizerId");

    let organizer: Organizers | null;

    if (rawOrganizerId) {
      const id = Number(rawOrganizerId);
      if (!Number.isInteger(id) || id <= 0) {
        throw new BadRequestError("Invalid organizer id");
      }
      organizer = await Organizers.findByPk(id);
    } else {
      organizer = await Organizers.findOne({ where: { ownerUserId: user.id } });
    }
    if (!organizer) throw new NotFoundError("Organizer not found");

    const event = await EventService.CreateEventService({
      ...parseEventForm(formData),
      organizerId: organizer.id,
    });

    return c.json({ message: "Event created", event }, 201);
  }

  static async updateAdminEvent(c: Context) {
    const formData = await c.req.formData();

    const event = await EventService.UpdateEventService(
      {
        id: EventHelper.parseEventId(c),
        allowStatusChange: true,
      },
      EventHelper.parseEventUpdateForm(formData),
    );
    return c.json({ message: "Event updated", event });
  }

  static async updateOrganizerEvent(c: Context) {
    const organizer = c.get("organizer");
    const formData = await c.req.formData();

    const event = await EventService.UpdateEventService(
      {
        id: EventHelper.parseEventId(c),
        organizerId: organizer.id,
        allowStatusChange: true,
      },
      EventHelper.parseEventUpdateForm(formData),
    );
    return c.json({ message: "Event updated", event });
  }

  static async joinEvent(c: Context) {
    const authUser = c.get("user") as { id: number };
    const eventId = Number(c.req.param("id"));

    if (!Number.isInteger(eventId) || eventId <= 0) {
      return c.json({ message: "Invalid event id" }, 400);
    }

    const [event, user] = await Promise.all([
      Event.findByPk(eventId),
      User.findByPk(authUser.id, { attributes: ["id", "name", "email"] }),
    ]);
    if (!event) return c.json({ message: "Event not found" }, 404);
    if (!user) return c.json({ message: "Unauthorized" }, 401);

    const { participant, created } = await EventService.joinEventService(
      user.id,
      eventId,
      `EVT-${eventId}-${nanoid(6)}`,
    );
    const qrCode = await QRCode.toDataURL(participant.ticketCode);

    if (created) {
      void SendTicketEmail(
        user.email,
        qrCode,
        {
          title: event.title,
          startAt: event.startAt,
          endAt: event.endAt,
          locationType: event.locationType,
          location: event.location,
          meetingLink: event.meetingLink,
        },
        user.name,
      ).catch((error) => {
        console.error("Failed to send ticket email:", error);
      });
    }

    return c.json({
      message: "Success joined",
      data: { qrCode, alreadyJoined: !created },
    });
  }

  static async getEventById(c: Context) {
    const id = Number(c.req.param("id"));

    if (!Number.isSafeInteger(id) || id <= 0) {
      return c.json({ message: "Invalid event ID" }, 400);
    }

    const event = await EventService.getEventByIdFunction({ id });

    if (!event) {
      return c.json({ message: "Event not found!" }, 404);
    }

    return c.json(event);
  }

  static async getEventBySlug(c: Context) {
    const slug = c.req.param("slug");
    const result = await EventService.getEventBySlugService({ slug });

    if (!result) {
      return c.json(
        {
          message: "Event not found!",
        },
        404,
      );
    }

    return c.json(result);
  }

  static async getEventMonthlyChart(c: Context) {
    const stats = await EventService.getEventMonthlyStats();

    return c.json({
      data: stats,
    });
  }

  static async getParticipantsMonthlyChart(c: Context) {
    const data = await EventService.getParticipantsMonthlyStats();
    return c.json({ data });
  }

  static async getUpcomingEventsController(c: Context) {
    const limit = Number(c.req.query("limit")) || 5;
    const organizerId = c.req.query("organizerId");

    const events = await EventService.getUpcomingEvents({
      limit,
      organizerId: organizerId ? Number(organizerId) : undefined,
    });

    return c.json({
      data: events,
    });
  }

  static async countUserHistory(c: Context) {
    const authUser = c.get("user") as { id: number };
    if (isNaN(authUser.id)) {
      console.log("NAN");
    }
    const total = await EventParticipantModel.count({
      where: { userId: authUser.id },
    });
    return c.json({ total });
  }
}
