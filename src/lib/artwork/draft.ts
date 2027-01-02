import { z } from "zod";

export const artworkDraftIdentity = z.object({
  id: z.string().uuid(),
  revision: z.string().regex(/^[1-9]\d{0,9}$/).refine((value) => Number(value) <= 2147483647),
});

export const artworkDraftFields = z.object({
  id: z.union([z.literal(""), z.string().uuid()]),
  title: z.string().trim().min(1).max(200).refine((value) => !/[\u0000-\u001f\u007f]/.test(value)),
  category: z.enum(["original", "print", "sculpture", "figurine", "other"]),
  description: z.string().max(10000),
  medium: z.string().max(500),
  dimensions: z.string().max(500),
  revision: z.string().regex(/^(0|[1-9]\d{0,9})$/),
}).refine(({ id, revision }) => Number(revision) <= 2147483647 &&
  (id ? revision !== "0" : revision === "0"));
