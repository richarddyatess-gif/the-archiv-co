"use server";

import Stripe from "stripe";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createPublishingClient } from "@/lib/artwork/publication";
import { createAuthClient } from "@/lib/auth/server";
import { getAuthConfig } from "@/lib/auth/config";
import { basketVariantLabel } from "@/lib/basket";
import { commerceCustomerSummarySchema, getCommerceCustomerOrder } from "@/lib/checkout/commerce-test-customer";
import { assertCommerceTestSession, commerceTestFlow, reconcileCommerceTestSession } from "@/lib/checkout/commerce-test-settlement";
import { quoteInputSchema, reviewedQuoteSchema } from "@/lib/checkout/quote";
import { commerceTestFoundationEnabled } from "@/lib/checkout/stripe-config";
import { stripeTestClient } from "@/lib/checkout/stripe-test-order";

const requestSchema = quoteInputSchema.extend({
  id: z.string().uuid(),
  expectedUser: z.string().uuid(),
  region: z.literal("uk"),
  reviewedQuote: reviewedQuoteSchema,
});

async function customerId(expectedUser: string) {
  if (!commerceTestFoundationEnabled()) throw new Error("Sandbox commerce foundation is unavailable.");
  const expected = z.string().uuid().parse(expectedUser);
  const client = await createAuthClient(true);
  const { data, error } = await client.auth.getUser();
  if (error && error.name !== "AuthSessionMissingError") {
    console.error("Unable to verify sandbox commerce account:", error.name);
    throw new Error("Unable to verify your account session.");
  }
  if (!data.user || data.user.id !== expected) {
    throw new Error("Your account session changed. Sign in again and reload checkout.");
  }
  return data.user.id;
}

export async function listCommerceTestOrders(expectedUser: string) {
  const owner = await customerId(expectedUser);
  const { data, error } = await createPublishingClient().rpc("list_commerce_customer_orders", { p_customer_id: owner });
  if (error) {
    console.error("Unable to list sandbox commerce orders:", error.code);
    throw new Error("Unable to load your sandbox orders.");
  }
  return z.array(commerceCustomerSummarySchema).max(50).parse(data);
}

export async function reserveCommerceTestOrder(input: unknown) {
  if (!commerceTestFoundationEnabled()) throw new Error("Sandbox commerce foundation is unavailable.");
  const parsed = requestSchema.safeParse(input);
  if (!parsed.success) return { error: "Review a UK test basket and delivery option." } as const;
  if (parsed.data.items.length > 99) return { error: "This sandbox checkout supports at most 99 artwork options." } as const;
  const owner = await customerId(parsed.data.expectedUser);
  const { data, error } = await createPublishingClient().rpc("reserve_commerce_order", {
    p_order_id: parsed.data.id, p_customer_id: owner, p_items: parsed.data.items,
    p_region: parsed.data.region, p_country_code: "GB", p_shipping_id: parsed.data.shippingId,
    p_reviewed_quote: parsed.data.reviewedQuote,
  });
  if (error) {
    if (error.code === "23505") return { error: "An existing test order is still held. Find it below and check its status." } as const;
    if (error.code === "40001") return { error: "The test total changed. Review it again before reserving." } as const;
    if (error.code === "22023") return { error: "The test basket, stock or delivery option changed. Review it again." } as const;
    console.error("Unable to reserve sandbox commerce order:", error.code);
    throw new Error("Unable to reserve the sandbox commerce order.");
  }
  const reserved = z.object({ id: z.string().uuid(), status: z.enum(["held", "paid", "released"]) }).parse(data);
  if (reserved.id !== parsed.data.id || reserved.status !== "held") {
    return { error: "This sandbox order is no longer held. Refresh your orders." } as const;
  }
  revalidatePath("/", "layout");
  return { id: reserved.id } as const;
}

export async function openCommerceTestOrder(expectedUser: string, input: unknown) {
  const owner = await customerId(expectedUser);
  const id = z.string().uuid().parse(input);
  const order = await getCommerceCustomerOrder(id, owner);
  if (!order) return { error: "This sandbox order could not be found for your account." } as const;
  if (order.status !== "held") return { error: "This sandbox order has already been settled." } as const;
  if (order.countryCode !== "GB") return { error: "This sandbox checkout currently supports UK orders only." } as const;
  if (!order.sessionId && Date.now() >= (order.sessionExpiresAt - 1860) * 1000) {
    return { error: "The test session is too old to open safely. Try cancelling this order; an uncertain session requires manual review." } as const;
  }
  const config = getAuthConfig();
  if (!config) throw new Error("Local checkout configuration is missing.");
  const stripe = stripeTestClient();
  if (!order.sessionId) {
    const begun = await createPublishingClient().rpc("begin_commerce_checkout_session", {
      p_order_id: order.id, p_customer_id: owner,
    });
    if (begun.error) {
      if (begun.error.code === "22023") return { error: "This sandbox order is no longer held. Refresh your orders." } as const;
      console.error("Unable to begin sandbox commerce session:", begun.error.code);
      throw new Error("Unable to begin the sandbox commerce session.");
    }
  }
  try {
    const session = order.sessionId
      ? await stripe.checkout.sessions.retrieve(order.sessionId)
      : await stripe.checkout.sessions.create({
        mode: "payment",
        allowed_payment_method_types: ["card"],
        adaptive_pricing: { enabled: false },
        automatic_tax: { enabled: false },
        shipping_address_collection: { allowed_countries: ["GB"] },
        metadata: { archiv_flow: commerceTestFlow },
        client_reference_id: order.id,
        expires_at: order.sessionExpiresAt,
        success_url: `${config.siteUrl}/checkout?commerce_test=returned`,
        cancel_url: `${config.siteUrl}/checkout?commerce_test=cancelled`,
        line_items: [
          ...order.lines.map((line) => ({
            price_data: {
              currency: "gbp", unit_amount: line.unitPrice,
              product_data: { name: `${line.title}${basketVariantLabel(line.variant) ? ` — ${basketVariantLabel(line.variant)}` : ""}` },
            },
            quantity: line.quantity,
          })),
          ...(order.shippingPrice ? [{
            price_data: { currency: "gbp", unit_amount: order.shippingPrice, product_data: { name: order.shippingName } },
            quantity: 1,
          }] : []),
        ],
      }, { idempotencyKey: `archiv-commerce-test-${order.id}` });
    assertCommerceTestSession(session, { ...order, sessionId: order.sessionId ?? session.id });
    if (session.status !== "open" || session.payment_status !== "unpaid" || !session.url) {
      return { error: "This sandbox session is no longer open. Check its payment status." } as const;
    }
    const destination = new URL(session.url);
    if (destination.protocol !== "https:" || destination.hostname !== "checkout.stripe.com" ||
      destination.port || destination.username || destination.password) {
      throw new Error("Sandbox checkout has an unexpected destination.");
    }
    const attached = await createPublishingClient().rpc("attach_commerce_checkout_session", {
      p_order_id: order.id, p_session_id: session.id, p_expires_at: session.expires_at,
    });
    if (attached.error) {
      console.error("Unable to attach sandbox commerce session:", attached.error.code);
      throw new Error("Unable to attach the sandbox commerce session.");
    }
    return { url: session.url } as const;
  } catch (reason) {
    if (!(reason instanceof Stripe.errors.StripeError)) throw reason;
    console.error("Unable to open sandbox commerce checkout.");
    return { error: "Stripe could not open this test checkout. Retry the same order; stock remains held." } as const;
  }
}

export async function checkCommerceTestOrder(expectedUser: string, input: unknown) {
  const owner = await customerId(expectedUser);
  const id = z.string().uuid().parse(input);
  const order = await getCommerceCustomerOrder(id, owner);
  if (!order) return { error: "This sandbox order could not be found for your account." } as const;
  if (order.status !== "held") return { status: order.status } as const;
  if (!order.sessionId) {
    return { error: "The test session reference is missing. Retry opening this order; stock remains held." } as const;
  }
  try {
    const status = await reconcileCommerceTestSession(order.sessionId);
    return { status } as const;
  } catch (reason) {
    if (!(reason instanceof Stripe.errors.StripeError)) throw reason;
    console.error("Unable to check sandbox commerce payment status.");
    return { error: "Stripe could not confirm the test payment. Stock remains held; retry later." } as const;
  }
}

export async function cancelCommerceTestOrder(expectedUser: string, input: unknown) {
  const owner = await customerId(expectedUser);
  const id = z.string().uuid().parse(input);
  const order = await getCommerceCustomerOrder(id, owner);
  if (!order) return { error: "This sandbox order could not be found for your account." } as const;
  if (order.status !== "held") return { status: order.status } as const;
  if (!order.sessionId) {
    const released = await createPublishingClient().rpc("release_commerce_order", {
      p_order_id: order.id, p_session_id: null,
    });
    if (released.error) {
      if (released.error.code === "22023") {
        return { error: "A Stripe session may have been started. Stock remains held for manual review." } as const;
      }
      console.error("Unable to release unstarted sandbox order:", released.error.code);
      throw new Error("Unable to release the sandbox order.");
    }
    revalidatePath("/", "layout");
    return { status: "released" } as const;
  }
  try {
    const stripe = stripeTestClient();
    const session = await stripe.checkout.sessions.retrieve(order.sessionId);
    assertCommerceTestSession(session, { ...order, sessionId: order.sessionId });
    if (session.status === "open" && session.payment_status === "unpaid") {
      await stripe.checkout.sessions.expire(order.sessionId);
    }
    return { status: await reconcileCommerceTestSession(order.sessionId) } as const;
  } catch (reason) {
    if (!(reason instanceof Stripe.errors.StripeError)) throw reason;
    console.error("Unable to cancel sandbox commerce checkout.");
    return { error: "Stripe could not confirm cancellation. Check the test payment status; stock remains held." } as const;
  }
}
