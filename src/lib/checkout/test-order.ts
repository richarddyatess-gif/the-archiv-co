import "server-only";
import { z } from "zod";
import { createPublishingClient } from "@/lib/artwork/publication";
import { basketVariant } from "@/lib/basket";

export const orderSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["held", "sold", "released"]),
  createdAt: z.string(),
  expiresAt: z.string(),
  region: z.enum(["uk", "international"]),
  shippingName: z.string(),
  shippingPrice: z.number().int().min(0),
  subtotal: z.string().regex(/^\d+$/),
  total: z.string().regex(/^\d+$/),
  lines: z.array(z.object({
    artworkId: z.string().uuid(),
    variant: basketVariant,
    title: z.string(),
    unitPrice: z.number().int().positive(),
    quantity: z.number().int().positive(),
  })).min(1),
});
export type TestOrder = z.infer<typeof orderSchema>;

export async function testOrderRpc(name: string, args: Record<string, unknown>) {
  const { data, error } = await createPublishingClient().rpc(name, args);
  if (error) {
    if (error.code === "40001") return { error: "The test total changed. Remove this test reference, then review the updated total before trying again." } as const;
    if (error.code === "22023") return { error: "The test basket or delivery option has changed. Check the details and try again." } as const;
    if (error.code === "42501") return { error: "This test order could not be found for this browser." } as const;
    console.error("Unable to process local test order:", error.code);
    throw new Error("Unable to process local test order.");
  }
  return { order: orderSchema.parse(data) } as const;
}
