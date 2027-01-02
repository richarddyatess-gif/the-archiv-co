import "server-only";
import { z } from "zod";
import { basketVariant } from "@/lib/basket";
import { createPublishingClient } from "@/lib/artwork/publication";

export const commerceCustomerOrderSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["held", "paid", "released"]),
  countryCode: z.string().regex(/^[A-Z]{2}$/),
  shippingName: z.string().min(1).max(80),
  shippingPrice: z.number().int().min(0).max(99999999),
  subtotal: z.string().regex(/^[1-9][0-9]{0,7}$/),
  sessionExpiresAt: z.number().int().positive(),
  sessionId: z.string().regex(/^cs_test_[a-zA-Z0-9]+$/).nullable(),
  createdAt: z.string(),
  lines: z.array(z.object({
    artworkId: z.string().uuid(),
    variant: basketVariant,
    title: z.string().min(1).max(200),
    quantity: z.number().int().positive(),
    unitPrice: z.number().int().positive(),
  })).min(1).max(99),
});
export const commerceCustomerSummarySchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["held", "paid", "released"]),
  createdAt: z.string(),
  total: z.string().regex(/^[1-9][0-9]{0,7}$/),
});
export type CommerceCustomerSummary = z.infer<typeof commerceCustomerSummarySchema>;

export async function getCommerceCustomerOrder(orderId: string, customerId: string) {
  const { data, error } = await createPublishingClient().rpc("get_commerce_customer_order", {
    p_order_id: orderId, p_customer_id: customerId,
  });
  if (error) {
    if (error.code === "42501") return null;
    console.error("Unable to load sandbox commerce order:", error.code);
    throw new Error("Unable to load the sandbox commerce order.");
  }
  return commerceCustomerOrderSchema.parse(data);
}
