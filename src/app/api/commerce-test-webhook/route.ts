import Stripe from "stripe";
import { z } from "zod";
import { commerceTestFoundationEnabled, getCommerceTestWebhookSecret } from "@/lib/checkout/stripe-config";
import { commerceTestFlow, reconcileCommerceTestSession } from "@/lib/checkout/commerce-test-settlement";
import { stripeTestClient } from "@/lib/checkout/stripe-test-order";

export const runtime = "nodejs";

const handled = new Set([
  "checkout.session.completed", "checkout.session.expired",
  "checkout.session.async_payment_succeeded", "checkout.session.async_payment_failed",
]);
const sessionEvent = z.object({
  id: z.string().regex(/^cs_test_[a-zA-Z0-9]+$/),
  metadata: z.record(z.string(), z.string()).nullable().optional(),
});

export async function POST(request: Request) {
  if (!commerceTestFoundationEnabled()) return new Response("Not found", { status: 404 });
  const signature = request.headers.get("stripe-signature");
  if (!signature) return new Response("Missing signature", { status: 400 });
  const body = await request.text();
  if (body.length > 1000000) return new Response("Payload too large", { status: 413 });
  let event: Stripe.Event;
  try {
    event = stripeTestClient().webhooks.constructEvent(body, signature, getCommerceTestWebhookSecret());
  } catch (reason) {
    if (!(reason instanceof Stripe.errors.StripeSignatureVerificationError) && !(reason instanceof SyntaxError)) throw reason;
    return new Response("Invalid signature", { status: 400 });
  }
  if (event.livemode) return new Response("Live events are not accepted", { status: 400 });
  if (!handled.has(event.type)) return new Response(null, { status: 200 });
  const parsed = sessionEvent.safeParse(event.data.object);
  if (!parsed.success) return new Response("Invalid test session", { status: 400 });
  if (parsed.data.metadata?.archiv_flow !== commerceTestFlow) return new Response(null, { status: 200 });
  await reconcileCommerceTestSession(parsed.data.id);
  return new Response(null, { status: 200 });
}
