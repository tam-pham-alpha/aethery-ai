import { z } from "zod";
export const visit = z
  .object({
    id: z.string().regex(/^[\w-]{1,96}$/),
    url: z.string().max(2048),
    title: z.string().max(256).nullable(),
    visitedAt: z.iso.datetime(),
  })
  .strict();
export type Visit = z.infer<typeof visit>;
export const batch = z
  .object({ visits: z.array(visit).min(1).max(100) })
  .strict();
export const range = {
  from: z.iso.datetime().optional(),
  to: z.iso.datetime().optional(),
};
export const page = {
  ...range,
  limit: z.number().int().min(1).max(50).default(10),
  cursor: z.number().int().min(0).max(100000000).default(0),
};
export const domain = z
  .string()
  .max(253)
  .regex(/^[a-z0-9.-]+$/);
export const search = z
  .object({
    ...page,
    query: z.string().trim().max(160).optional(),
    domains: z.array(domain).max(20).optional(),
  })
  .strict();
export const deletion = z.union([
  z.object({ all: z.literal(true) }).strict(),
  z.object({ urls: z.array(z.string().max(2048)).min(1).max(100) }).strict(),
]);
