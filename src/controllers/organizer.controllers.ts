import type { Context } from "hono";
import { OrganizerService } from "../service/organizer-service";

export class OrganizerController {
  static async getAllOrganizer(c: Context) {
    const limit = Number(c.req.query("limit")) || 10;
    const page = Number(c.req.query("page")) || 1;
    const search = c.req.query("search");

    const result = await OrganizerService.getAllOrganizerFunc({
      limit,
      page,
      search,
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

  static async getOrganizerBySlug(c: Context) {
    const slug = c.req.param("slug");
    try {
      const result = await OrganizerService.getOrganizerBySlugService({ slug });
      return c.json(result);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Terjadi kesalahan server";
      return c.json({ success: false, message }, 500);
    }
  }

  static async getUpcomingEventsController(c: Context) {
    const limit = Number(c.req.query("limit")) || 5;
    const organizerSlug = c.req.param("slug");
    console.log(organizerSlug);

    const events = await OrganizerService.getUpcomingEvents({
      limit,
      organizerSlug,
    });

    return c.json({
      data: events,
    });
  }

  static handleError(c: Context, err: unknown) {
    const message = err instanceof Error ? err.message : "UNKNOWN";

    switch (message) {
      case "ORGANIZER_NOT_FOUND":
        return c.json({ success: false, message: "Organizer not found!" }, 404);
      case "CANNOT_FOLLOW_SELF":
        return c.json(
          {
            success: false,
            message: "Tidak bisa follow organizer milik sendiri",
          },
          400,
        );
      default:
        console.error("[organizerFollow]", err);
        return c.json(
          { success: false, message: "Terjadi kesalahan server" },
          500,
        );
    }
  }

  static parseOrganizerId(c: Context): number | null {
    const id = Number(c.req.param("id"));
    return Number.isInteger(id) && id > 0 ? id : null;
  }

  static async followController(c: Context) {
    const organizerId = OrganizerController.parseOrganizerId(c);
    if (!organizerId) {
      return c.json({ success: false, message: "ID organizer not valid" }, 400);
    }

    try {
      const userId = c.get("user").id as number;
      const result = await OrganizerService.followOrganizer(
        userId,
        organizerId,
      );
      return c.json({ success: true, data: result }, 200);
    } catch (err) {
      return OrganizerController.handleError(c, err);
    }
  }

  static async unfollowController(c: Context) {
    const organizerId = OrganizerController.parseOrganizerId(c);
    if (!organizerId) {
      return c.json(
        { success: false, message: "ID organizer tidak valid" },
        400,
      );
    }

    try {
      const userId = c.get("user").id as number;
      const result = await OrganizerService.unfollowOrganizer(
        userId,
        organizerId,
      );
      return c.json({ success: true, data: result }, 200);
    } catch (err) {
      return OrganizerController.handleError(c, err);
    }
  }

  static async isFollowingController(c: Context) {
    const organizerId = OrganizerController.parseOrganizerId(c);
    if (!organizerId) {
      return c.json(
        { success: false, message: "ID organizer tidak valid" },
        400,
      );
    }

    try {
      const userId = c.get("user").id as number;
      const following = await OrganizerService.isFollowing(userId, organizerId);
      return c.json({ success: true, data: { following } }, 200);
    } catch (err) {
      return OrganizerController.handleError(c, err);
    }
  }
}
