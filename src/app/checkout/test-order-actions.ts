"use server";

import { z } from "zod";
import { testOrdersEnabled } from "@/lib/checkout/config";
import { quoteInputSchema, reviewedQuoteSchema } from "@/lib/checkout/quote";
import { testOrderRpc } from "@/lib/checkout/test-order";
import { testOwnerDigest } from "@/lib/checkout/test-owner";

const orderId = z.string().uuid();
const requestSchema = quoteInputSchema.extend({ id: orderId, reviewedQuote: reviewedQuoteSchema });

export async function createTestOrder(input: unknown) {
  if (!testOrdersEnabled()) throw new Error("Test orders are unavailable.");
  const parsed = requestSchema.safeParse(input);
  if (!parsed.success) return { error: "Check your test basket and delivery option." } as const;
  const digest = await testOwnerDigest(true);
  return testOrderRpc("create_experimental_test_order", {
    p_order_id: parsed.data.id, p_owner_digest: digest, p_items: parsed.data.items,
    p_region: parsed.data.region, p_shipping_id: parsed.data.shippingId, p_reviewed_quote: parsed.data.reviewedQuote,
  });
}

export async function getTestOrder(id: unknown) {
  if (!testOrdersEnabled()) throw new Error("Test orders are unavailable.");
  const parsed = orderId.safeParse(id);
  const digest = await testOwnerDigest(false);
  if (!parsed.success || !digest) return { error: "This test order could not be found for this browser." } as const;
  return testOrderRpc("get_experimental_test_order", { p_order_id: parsed.data, p_owner_digest: digest });
}

export async function settleTestOrder(input: unknown) {
  if (!testOrdersEnabled()) throw new Error("Test orders are unavailable.");
  const parsed = z.object({ id: orderId, outcome: z.enum(["released", "sold"]) }).safeParse(input);
  const digest = await testOwnerDigest(false);
  if (!parsed.success || !digest) return { error: "This test order could not be found for this browser." } as const;
  return testOrderRpc("settle_experimental_test_order", {
    p_order_id: parsed.data.id, p_owner_digest: digest, p_outcome: parsed.data.outcome,
  });
}
