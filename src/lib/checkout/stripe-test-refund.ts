import "server-only";
import { z } from "zod";
import { stripeTestOrderSchema } from "@/lib/checkout/stripe-test-order";

export const stripeTestRefundSchema = z.object({
  id: z.string().uuid(),
  orderId: z.string().uuid(),
  amount: z.number().int().positive(),
  status: z.enum(["requested", "pending", "succeeded", "failed", "canceled"]),
  refundId: z.string().regex(/^re_[a-zA-Z0-9]+$/).nullable(),
  createdAt: z.number().int().positive(),
  order: stripeTestOrderSchema,
});

export const stripeTestRefundListSchema = z.array(stripeTestRefundSchema.pick({
  id: true, orderId: true, amount: true, status: true,
}));
