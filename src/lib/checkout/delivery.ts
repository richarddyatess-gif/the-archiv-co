import { z } from "zod";

const text = (max: number) => z.string().trim().min(1).max(max)
  .refine((value) => !/[\u0000-\u001f\u007f]/.test(value));

export const deliverySchema = z.object({
  email: z.string().trim().email().max(254),
  name: text(120),
  address: text(200),
  address2: z.union([z.literal(""), text(200)]),
  city: text(100),
  postcode: z.union([z.literal(""), text(32)]),
  country: text(100),
  state: z.union([z.literal(""), text(100)]).optional(),
  countryCode: z.string().regex(/^[A-Z]{2}$/).optional(),
});
