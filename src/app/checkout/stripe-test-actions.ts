"use server";

import Stripe from "stripe";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { getAuthConfig } from "@/lib/auth/config";
import { createPublishingClient } from "@/lib/artwork/publication";
import { basketVariantLabel } from "@/lib/basket";
import { quoteInputSchema, reviewedQuoteSchema } from "@/lib/checkout/quote";
import { deliverySchema } from "@/lib/checkout/delivery";
import { getStripeTestAutoTaxCodes, stripeTestAutoTaxCheckoutEnabled, stripeTestCheckoutEnabled } from "@/lib/checkout/stripe-config";
import { matchesStripeTestSession, stripeTestClient, stripeTestOrderSchema, stripeTestOutcome, stripeTestSettlement } from "@/lib/checkout/stripe-test-order";
import { testOwnerDigest } from "@/lib/checkout/test-owner";

const requestSchema = quoteInputSchema.extend({
  id: z.string().uuid(), reviewedQuote: reviewedQuoteSchema, delivery: deliverySchema.optional(),
  taxCountry: z.string().regex(/^[A-Z]{2}$/).optional(),
});

export async function getStripeTestOrder(input: unknown) {
  if (!stripeTestCheckoutEnabled()) throw new Error("Stripe test checkout is unavailable.");
  const parsed = z.string().uuid().safeParse(input);
  const digest = await testOwnerDigest(false);
  if (!parsed.success || !digest) return { error: "This test order could not be found for this browser." } as const;
  const { data, error } = await createPublishingClient().rpc("get_experimental_stripe_order", {
    p_order_id: parsed.data, p_owner_digest: digest,
  });
  if (error) {
    if (error.code === "42501") return { error: "This test order could not be found for this browser." } as const;
    console.error("Unable to load Stripe test order:", error.code);
    throw new Error("Unable to load Stripe test order.");
  }
  return { order: stripeTestOrderSchema.parse(data) } as const;
}

export async function reconcileStripeTestOrder(input: unknown) {
  const found = await getStripeTestOrder(input);
  if (found.error !== undefined) return found;
  const order = found.order;
  if (order.holdStatus !== "held") return { order } as const;
  if (!order.sessionId) {
    return { error: "The test session reference is missing. Stock remains held for manual review." } as const;
  }
  try {
    const session = await stripeTestClient().checkout.sessions.retrieve(order.sessionId);
    const settlement = stripeTestSettlement(session, order);
    if (!settlement) return { order, message: "Stripe has not confirmed a final outcome. Test stock remains held." } as const;
    const { error } = await createPublishingClient().rpc(settlement.name, settlement.args);
    if (error) {
      console.error("Unable to reconcile Stripe test order:", error.code);
      throw new Error("Unable to reconcile Stripe test order.");
    }
    revalidatePath("/", "layout");
    return getStripeTestOrder(order.id);
  } catch (reason) {
    if (!(reason instanceof Stripe.errors.StripeError)) throw reason;
    console.error("Unable to retrieve Stripe test session for reconciliation.");
    return { error: "Stripe could not be reached. Retry the status check to confirm the test stock." } as const;
  }
}

export async function startStripeTestCheckout(input: unknown) {
  if (!stripeTestCheckoutEnabled()) throw new Error("Stripe test checkout is unavailable.");
  const parsed = requestSchema.safeParse(input);
  if (!parsed.success) return { error: "Review your test basket and delivery option." } as const;
  const autoTaxEnabled = stripeTestAutoTaxCheckoutEnabled();
  if (parsed.data.taxCountry && !autoTaxEnabled) return { error: "Automatic test tax checkout is unavailable." } as const;
  if (parsed.data.taxCountry && (!parsed.data.delivery || parsed.data.delivery.countryCode !== parsed.data.taxCountry ||
    (parsed.data.region === "uk" && parsed.data.taxCountry !== "GB") ||
    (parsed.data.region === "international" && parsed.data.taxCountry === "GB"))) {
    return { error: "The test country does not match the delivery option." } as const;
  }
  if (parsed.data.delivery && parsed.data.region === "uk" && parsed.data.delivery.country !== "United Kingdom") {
    return { error: "The test delivery country does not match the delivery option." } as const;
  }
  if (!parsed.data.delivery || (autoTaxEnabled && !parsed.data.taxCountry)) {
    const existing = await getStripeTestOrder(parsed.data.id);
    if (existing.error !== undefined) return { error: "Review fictional delivery details before starting a new test order." } as const;
  }
  const digest = await testOwnerDigest(true);
  const client = createPublishingClient();
  const { data, error } = await client.rpc(parsed.data.taxCountry ? "create_experimental_stripe_tax_order" : parsed.data.delivery
    ? "create_experimental_stripe_order_with_delivery" : "create_experimental_stripe_order", {
    p_order_id: parsed.data.id, p_owner_digest: digest, p_items: parsed.data.items,
    p_region: parsed.data.region, p_shipping_id: parsed.data.shippingId, p_reviewed_quote: parsed.data.reviewedQuote,
    ...(parsed.data.delivery ? { p_delivery: parsed.data.delivery } : {}),
    ...(parsed.data.taxCountry ? { p_tax_country: parsed.data.taxCountry } : {}),
  });
  if (error) {
    if (error.code === "40001") return { error: "The test total changed. Review it again before starting checkout." } as const;
    if (error.code === "22023") return { error: "The test basket or delivery option has changed." } as const;
    if (error.code === "42501") return { error: "This test order belongs to another browser." } as const;
    console.error("Unable to reserve Stripe test stock:", error.code);
    throw new Error("Unable to reserve Stripe test stock.");
  }

  const order = stripeTestOrderSchema.parse(data);
  if (order.taxCountry !== parsed.data.taxCountry) return { error: "This test order uses a different tax checkout." } as const;
  if (order.holdStatus !== "held") return { error: "This test order has already been settled." } as const;
  const total = BigInt(order.total);
  if (order.lines.length > 99 || total < BigInt(30) || total > BigInt(99999999)) {
    return { error: "This test order is outside Stripe's supported checkout limits. The test stock remains held for review." } as const;
  }
  const config = getAuthConfig();
  if (!config) throw new Error("Local checkout configuration is missing.");
  const stripe = stripeTestClient();
  const taxCodes = order.taxCountry ? getStripeTestAutoTaxCodes() : null;
  try {
    if (!order.sessionId && Date.now() >= (order.sessionExpiresAt - 1860) * 1000) {
      return { error: "The test checkout could not be started in time. Test stock remains held for review." } as const;
    }
    const session = order.sessionId
      ? await stripe.checkout.sessions.retrieve(order.sessionId)
      : await stripe.checkout.sessions.create({
        mode: "payment",
        allowed_payment_method_types: ["card"],
        adaptive_pricing: { enabled: false },
        ...(order.taxCountry ? {
          automatic_tax: { enabled: true },
          shipping_address_collection: { allowed_countries: [order.taxCountry] },
        } : {}),
        client_reference_id: order.id,
        expires_at: order.sessionExpiresAt,
        success_url: `${config.siteUrl}/checkout?stripe=returned`,
        cancel_url: `${config.siteUrl}/checkout?stripe=cancelled`,
        line_items: [
          ...order.lines.map((line) => ({
            price_data: {
              currency: "gbp", unit_amount: line.unitPrice,
              ...(taxCodes ? { tax_behavior: "exclusive" as const } : {}),
              product_data: { name: `${line.title}${basketVariantLabel(line.variant) ? ` — ${basketVariantLabel(line.variant)}` : ""}`,
                ...(taxCodes ? { tax_code: taxCodes.product } : {}) },
            },
            quantity: line.quantity,
          })),
          ...(order.shippingPrice ? [{
            price_data: { currency: "gbp", unit_amount: order.shippingPrice,
              ...(taxCodes ? { tax_behavior: "exclusive" as const } : {}),
              product_data: { name: order.shippingName, ...(taxCodes ? { tax_code: taxCodes.shipping } : {}) } },
            quantity: 1,
          }] : []),
        ],
      }, { idempotencyKey: `archiv-local-test-${order.id}` });
    if (!matchesStripeTestSession(session, order) || session.status !== "open" ||
      session.payment_status !== "unpaid" || !session.url) {
      throw new Error("Stripe test session did not match the reserved order.");
    }
    const destination = new URL(session.url);
    if (destination.protocol !== "https:" || destination.hostname !== "checkout.stripe.com") {
      throw new Error("Stripe test session has an unexpected destination.");
    }
    const attached = await client.rpc("attach_experimental_stripe_session", {
      p_order_id: order.id, p_owner_digest: digest, p_session_id: session.id,
    });
    if (attached.error) {
      console.error("Unable to attach Stripe test session:", attached.error.code);
      throw new Error("Unable to attach Stripe test session.");
    }
    return { url: session.url } as const;
  } catch (reason) {
    if (!(reason instanceof Stripe.errors.StripeError)) throw reason;
    console.error("Unable to start Stripe test checkout.");
    return { error: "Stripe test checkout could not be started. Retry this same test order; its stock remains held." } as const;
  }
}

export async function cancelStripeTestCheckout(input: unknown) {
  if (!stripeTestCheckoutEnabled()) throw new Error("Stripe test checkout is unavailable.");
  const parsed = z.string().uuid().safeParse(input);
  const digest = await testOwnerDigest(false);
  if (!parsed.success || !digest) return { error: "This test order could not be found for this browser." } as const;
  const client = createPublishingClient();
  const { data, error } = await client.rpc("get_experimental_stripe_order", {
    p_order_id: parsed.data, p_owner_digest: digest,
  });
  if (error) {
    if (error.code === "42501") return { error: "This test order could not be found for this browser." } as const;
    console.error("Unable to load Stripe test order:", error.code);
    throw new Error("Unable to load Stripe test order.");
  }
  const order = stripeTestOrderSchema.parse(data);
  if (!order.sessionId) return { error: "The test session is not confirmed. Test stock remains held for review." } as const;
  const stripe = stripeTestClient();
  try {
    let session = await stripe.checkout.sessions.retrieve(order.sessionId);
    if (!matchesStripeTestSession(session, order)) throw new Error("Stripe test session did not match the reserved order.");
    if (session.status === "open") session = await stripe.checkout.sessions.expire(order.sessionId);
    if (stripeTestOutcome(session, order) !== "released") {
      return { error: "The Stripe test payment may have completed. Stock stays held until its status is confirmed." } as const;
    }
    const settled = await client.rpc("settle_experimental_stripe_session", {
      p_session_id: order.sessionId, p_outcome: "released",
    });
    if (settled.error) {
      console.error("Unable to release Stripe test stock:", settled.error.code);
      throw new Error("Unable to release Stripe test stock.");
    }
    revalidatePath("/", "layout");
    return { released: true } as const;
  } catch (reason) {
    if (!(reason instanceof Stripe.errors.StripeError)) throw reason;
    console.error("Unable to cancel Stripe test checkout.");
    return { error: "Stripe test checkout could not be cancelled. Stock remains held; retry later." } as const;
  }
}
