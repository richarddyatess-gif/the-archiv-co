import "server-only";
import Stripe from "stripe";
import { z } from "zod";
import { orderSchema } from "@/lib/checkout/test-order";
import { deliverySchema } from "@/lib/checkout/delivery";
import { getStripeTestSecretKey, stripeTestCheckoutEnabled } from "@/lib/checkout/stripe-config";

export const stripeTestOrderSchema = orderSchema.extend({
  sessionExpiresAt: z.number().int().positive(),
  sessionId: z.string().regex(/^cs_test_[a-zA-Z0-9]+$/).nullable(),
  holdStatus: z.enum(["held", "sold", "released"]),
  taxCountry: z.string().regex(/^[A-Z]{2}$/).optional(),
  tax: z.number().int().min(0).optional(),
});
export type StripeTestOrder = z.infer<typeof stripeTestOrderSchema>;

export function stripeTestClient() {
  if (!stripeTestCheckoutEnabled()) throw new Error("Stripe test checkout is unavailable.");
  const key = getStripeTestSecretKey();
  if (!key) throw new Error("Stripe test key is unavailable.");
  return new Stripe(key, { timeout: 10000, maxNetworkRetries: 0 });
}

export function matchesStripeTestSession(session: Stripe.Checkout.Session, order: StripeTestOrder) {
  const common = session.livemode === false && session.mode === "payment" &&
    session.client_reference_id === order.id && session.currency === "gbp" &&
    session.expires_at === order.sessionExpiresAt &&
    (!order.sessionId || session.id === order.sessionId);
  if (!common) return false;
  if (!order.taxCountry) return session.amount_total !== null && String(session.amount_total) === order.total;
  const base = BigInt(order.subtotal) + BigInt(order.shippingPrice);
  return session.automatic_tax?.enabled === true &&
    session.shipping_address_collection?.allowed_countries.length === 1 &&
    session.shipping_address_collection.allowed_countries[0] === order.taxCountry &&
    session.amount_subtotal !== null && BigInt(session.amount_subtotal) === base;
}

export function stripeTestShippingDelivery(session: Stripe.Checkout.Session) {
  const shipping = session.collected_information?.shipping_details;
  const address = shipping?.address;
  return deliverySchema.safeParse({
    email: session.customer_details?.email,
    name: shipping?.name,
    address: address?.line1,
    address2: address?.line2 ?? "",
    city: address?.city,
    postcode: address?.postal_code ?? "",
    country: address?.country,
    countryCode: address?.country,
    state: address?.state ?? "",
  });
}

function taxSettlement(session: Stripe.Checkout.Session, order: StripeTestOrder) {
  const tax = session.total_details?.amount_tax;
  const total = session.amount_total;
  const delivery = stripeTestShippingDelivery(session);
  const base = BigInt(order.subtotal) + BigInt(order.shippingPrice);
  if (session.automatic_tax?.status !== "complete" || !Number.isSafeInteger(tax) || tax === undefined || tax < 0 ||
    !Number.isSafeInteger(total) || total === null || total > 99999999 ||
    BigInt(total) !== base + BigInt(tax) || session.total_details?.amount_discount !== 0 ||
    (session.total_details?.amount_shipping !== 0 && session.total_details?.amount_shipping !== null) ||
    !delivery.success || delivery.data.countryCode !== order.taxCountry ||
    (order.holdStatus === "sold" && (order.tax !== tax || order.total !== String(total)))) {
    throw new Error("Stripe test tax or delivery did not match the reserved order.");
  }
  return { tax, total, delivery: delivery.data };
}

export function stripeTestOutcome(session: Stripe.Checkout.Session, order: StripeTestOrder) {
  if (!order.sessionId || !matchesStripeTestSession(session, order)) {
    throw new Error("Stripe test session did not match the reserved order.");
  }
  if (session.status === "complete" && session.payment_status === "paid") {
    if (order.taxCountry) taxSettlement(session, order);
    return "sold";
  }
  if (session.status === "expired" && session.payment_status === "unpaid") return "released";
  return null;
}

export function stripeTestSettlement(session: Stripe.Checkout.Session, order: StripeTestOrder) {
  const outcome = stripeTestOutcome(session, order);
  if (!outcome) return null;
  if (outcome === "sold" && order.taxCountry) {
    const tax = taxSettlement(session, order);
    return { name: "settle_experimental_stripe_tax_session", args: {
      p_session_id: session.id, p_tax: tax.tax, p_total: tax.total, p_delivery: tax.delivery,
    } };
  }
  return { name: "settle_experimental_stripe_session", args: { p_session_id: session.id, p_outcome: outcome } };
}
