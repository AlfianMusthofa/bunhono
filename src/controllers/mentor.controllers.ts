import type { Context } from "hono";
import {
  AddMentorService,
  AdminAddMentorService,
  GetAllMentorsService,
  UpdateMentorService,
} from "../service/mentor-service";
import { BadRequestError } from "../errors/BadRequestError";

export const addMentor = async (c: Context) => {
  const organizer = c.get("organizer");

  const formdata = await c.req.formData();
  const name = formdata.get("name") as string;
  const position = formdata.get("position") as string;
  const bio = formdata.get("bio") as string;
  const image = formdata.get("image") as File;

  try {
    await AddMentorService(name, position, bio, image, organizer.id);
    return c.json({ message: "Mentor has been created!" });
  } catch (error) {
    console.log(error);
  }
};

export const adminAddMentor = async (c: Context) => {
  const user = c.get("user");
  const formdata = await c.req.formData();

  const rawOrganizerId = formdata.get("organizerId");
  let organizerId: number | null = null;

  if (typeof rawOrganizerId === "string" && rawOrganizerId !== "") {
    organizerId = Number(rawOrganizerId);
    if (!Number.isInteger(organizerId) || organizerId <= 0) {
      throw new BadRequestError("Invalid organizer id");
    }
  }

  const name = formdata.get("name");
  const position = formdata.get("position");
  const bio = formdata.get("bio");
  const image = formdata.get("image");

  const mentor = await AdminAddMentorService(
    user.id,
    organizerId,
    typeof name === "string" ? name : "",
    typeof position === "string" ? position : "",
    typeof bio === "string" ? bio : "",
    image instanceof File ? image : null,
  );

  return c.json({ message: "Mentor has been created!", mentor }, 201);
};

const parseQuery = (c: Context) => {
  const page = Math.max(1, Math.floor(Number(c.req.query("page"))) || 1);
  const limit = Math.min(
    50,
    Math.max(1, Math.floor(Number(c.req.query("limit"))) || 5),
  );
  const search = c.req.query("search");
  return { page, limit, search };
};

export const getAllMentors = async (c: Context) => {
  const { limit, page, search } = parseQuery(c);
  return c.json(await GetAllMentorsService(limit, page, search));
};

export const getAdminMentors = async (c: Context) => {
  const { limit, page, search } = parseQuery(c);
  return c.json(await GetAllMentorsService(limit, page, search));
};

export const getOrganizerMentors = async (c: Context) => {
  const organizer = c.get("organizer");
  const { limit, page, search } = parseQuery(c);
  return c.json(await GetAllMentorsService(limit, page, search, organizer.id));
};

export const updateMentor = async (c: Context) => {
  const id = Number(c.req.param("id"));
  const formData = await c.req.formData();
  const name = formData.get("name") as string;
  const position = formData.get("position") as string;
  const bio = formData.get("bio") as string;
  const image = formData.get("image") as File;

  try {
    await UpdateMentorService(id, name, position, bio, image);
    return c.json({ message: "Mentor updated!" });
  } catch (error) {
    console.log(error);
  }
};
