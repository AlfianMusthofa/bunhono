export const text = (formData: FormData, key: string) => {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
};

export const parseEventForm = (formData: FormData) => {
  const image = formData.get("image");
  return {
    title: text(formData, "title"),
    description: text(formData, "description"),
    location: text(formData, "location"),
    meetingLink: text(formData, "meetingLink"),
    locationType: text(formData, "locationType"),
    priceType: text(formData, "priceType"),
    price: Number(text(formData, "price")),
    startAtRaw: text(formData, "startAt"),
    endAtRaw: text(formData, "endAt"),
    mentorId: Number(text(formData, "mentorId")),
    categoryId: Number(text(formData, "categoryId")),
    statusId: Number(text(formData, "statusId")),
    capacity: Number(text(formData, "capacity")),
    image: image instanceof File ? image : null,
  };
};
