import { requireRole } from "./auth.middleware";

export const requireAdmin = requireRole("admin");
