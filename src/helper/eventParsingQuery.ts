import type { Context } from "hono";

export const parseEventQuery = (c: Context) => {
  const page = Math.max(1, Math.floor(Number(c.req.query("page"))) || 1);
  const limit = Math.min(
    50,
    Math.max(1, Math.floor(Number(c.req.query("limit"))) || 10),
  );
  return {
    page,
    limit,
    status: c.req.query("status") || undefined,
    category: c.req.query("category") || undefined,
    search: c.req.query("search")?.trim() || undefined,
  };
};

export const formatEventList = (result: {
  rows: unknown[];
  count: number;
  page: number;
  limit: number;
  totalPages: number;
}) => ({
  data: result.rows,
  meta: {
    total: result.count,
    page: result.page,
    limit: result.limit,
    totalPages: Math.max(1, result.totalPages),
  },
});
