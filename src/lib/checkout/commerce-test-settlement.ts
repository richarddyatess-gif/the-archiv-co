import "server-only";
import type Stripe from "stripe";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createPublishingClient } from "@/lib/artwork/publication";
import { commerceTestFoundationEnabled } from "@/lib/checkout/stripe-config";
import { stripeTestClient, stripeTestShippingDelivery } from "@/lib/checkout/stripe-test-order";

export const commerceTestFlow = "commerce_foundation_v1";
const testSessionId = z.string().regex(/^cs_test_[a-zA-Z0-9]+$/);
const commerceSessionOrder = z.object({
  id: z.string().uuid(),
  status: z.enum(["held", "paid", "released"]),
  countryCode: z.string().regex(/^[A-Z]{2}$/),
  shippingPrice: z.number().int().min(0).max(99999999),
  subtotal: z.string().regex(/^[1-9][0-9]{0,7}$/),
  sessionExpiresAt: z.number().int().positive(),
  sessionId: testSessionId,
});
type CommerceSessionOrder = z.infer<typeof commerceSessionOrder>;

export function assertCommerceTestSession(session: Stripe.Checkout.Session, order: CommerceSessionOrder) {
  const base = Number(order.subtotal) + order.shippingPrice;
  const details = session.total_details;
  if (base > 99999999 || session.livemode !== false || session.mode !== "payment" ||
    session.metadata?.archiv_flow !== commerceTestFlow || session.id !== order.sessionId ||
    session.client_reference_id !== order.id || session.expires_at !== order.sessionExpiresAt ||
    session.currency !== "gbp" || session.automatic_tax.enabled !== false ||
    session.payment_method_types.length !== 1 || session.payment_method_types[0] !== "card" ||
    session.shipping_address_collection?.allowed_countries.length !== 1 ||
    session.shipping_address_collection.allowed_countries[0] !== order.countryCode ||
    session.amount_subtotal !== base || session.amount_total !== base ||
    !details || details.amount_discount !== 0 || details.amount_tax !== 0 ||
    (details.amount_shipping !== 0 && details.amount_shipping !== null)) {
    throw new Error("Sandbox session does not match the reserved commerce order.");
  }
}

function commerceTestSettlement(session: Stripe.Checkout.Session, order: CommerceSessionOrder) {
  assertCommerceTestSession(session, order);
  const base = Number(order.subtotal) + order.shippingPrice;
  if (session.status === "expired" && session.payment_status === "unpaid") {
    return { name: "release_commerce_order" as const, args: {
      p_order_id: order.id, p_session_id: order.sessionId,
    } };
  }
  if (session.status !== "complete" || session.payment_status !== "paid") return null;

  const delivery = stripeTestShippingDelivery(session);
  const paymentIntent = typeof session.payment_intent === "string"
    ? session.payment_intent : session.payment_intent?.id;
  if (!delivery.success || delivery.data.countryCode !== order.countryCode ||
    !paymentIntent || !/^pi_[a-zA-Z0-9]+$/.test(paymentIntent)) {
    throw new Error("Sandbox payment or delivery does not match the reserved commerce order.");
  }
  return { name: "settle_commerce_order_paid" as const, args: {
    p_order_id: order.id, p_session_id: order.sessionId, p_payment_intent_id: paymentIntent,
    p_currency: "gbp", p_amount_subtotal: base, p_tax: 0, p_total: base, p_delivery: delivery.data,
  } };
}

export async function reconcileCommerceTestSession(id: string) {
  if (!commerceTestFoundationEnabled()) throw new Error("Commerce test foundation is unavailable.");
  const sessionId = testSessionId.parse(id);
  const client = createPublishingClient();
  const lookup = await client.rpc("get_commerce_order_session", { p_session_id: sessionId });
  if (lookup.error) {
    console.error("Unable to find sandbox commerce session:", lookup.error.code);
    throw new Error("Sandbox commerce session is not ready.");
  }
  const order = commerceSessionOrder.parse(lookup.data);
  const stripe = stripeTestClient();
  const session = await stripe.checkout.sessions.retrieve(sessionId);
  const settlement = commerceTestSettlement(session, order);
  if (!settlement) return "pending";

  if (settlement.name === "settle_commerce_order_paid") {
    const intent = await stripe.paymentIntents.retrieve(settlement.args.p_payment_intent_id);
    if (intent.id !== settlement.args.p_payment_intent_id || intent.livemode !== false ||
      intent.status !== "succeeded" || intent.currency !== "gbp" ||
      intent.amount !== settlement.args.p_total || intent.amount_received !== settlement.args.p_total) {
      throw new Error("Sandbox payment intent does not match the reserved commerce order.");
    }
  }
  const result = await client.rpc(settlement.name, settlement.args);
  if (result.error) {
    console.error("Unable to settle sandbox commerce session:", result.error.code);
    throw new Error("Sandbox commerce settlement failed.");
  }
  revalidatePath("/", "layout");
  return settlement.name === "settle_commerce_order_paid" ? "paid" : "released";
}
