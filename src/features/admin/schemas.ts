import { z } from "zod";

import { ROLES } from "~/constants/auth";

export const userIdSchema = z.object({ userId: z.uuid() });
export type UserIdInput = z.infer<typeof userIdSchema>;

export const setRoleSchema = z.object({
  userId: z.uuid(),
  role: z.enum(ROLES),
});
export type SetRoleInput = z.infer<typeof setRoleSchema>;

export const banUserSchema = z.object({
  userId: z.uuid(),
  reason: z.string().trim().max(200).optional(),
  /** Omit for a permanent ban. */
  days: z.number().int().min(1).max(365).optional(),
});
export type BanUserInput = z.infer<typeof banUserSchema>;

export const PAGE_SIZE = 10;

/** Parsed from the URL on the users page; anything invalid falls back. */
export const listUsersQuerySchema = z.object({
  q: z.string().trim().max(100).catch(""),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});
