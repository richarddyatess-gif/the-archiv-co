import Stripe from "stripe";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createPublishingClient } from "@/lib/artwork/publication";
import { getStripeTestWebhookSecret, stripeTestCheckoutEnabled } from "@/lib/checkout/stripe-config";
import { stripeTestClient, stripeTestOrderSchema, stripeTestSettlement } from "@/lib/checkout/stripe-test-order";

export const runtime = "nodejs";

const handled = new Set([
  "checkout.session.completed", "checkout.session.expired",
  "checkout.session.async_payment_succeeded", "checkout.session.async_payment_failed",
]);
const sessionId = z.object({ id: z.string().regex(/^cs_test_[a-zA-Z0-9]+$/) });

export async function POST(request: Request) {
  if (!stripeTestCheckoutEnabled()) return new Response("Not found", { status: 404 });
  const signature = request.headers.get("stripe-signature");
  if (!signature) return new Response("Missing signature", { status: 400 });
  const body = await request.text();
  if (body.length > 1000000) return new Response("Payload too large", { status: 413 });
  const stripe = stripeTestClient();
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(body, signature, getStripeTestWebhookSecret());
  } catch (reason) {
    if (!(reason instanceof Stripe.errors.StripeSignatureVerificationError) && !(reason instanceof SyntaxError)) throw reason;
    return new Response("Invalid signature", { status: 400 });
  }
  if (event.livemode) return new Response("Live events are not accepted", { status: 400 });
  if (!handled.has(event.type)) return new Response(null, { status: 200 });
  const parsed = sessionId.safeParse(event.data.object);
  if (!parsed.success) return new Response("Invalid test session", { status: 400 });
  const client = createPublishingClient();
  const { data, error } = await client.rpc("get_experimental_stripe_session", { p_session_id: parsed.data.id });
  if (error) {
    console.error("Unable to find Stripe test session:", error.code);
    return new Response("Test session is not ready", { status: 503 });
  }
  const order = stripeTestOrderSchema.parse(data);
  const session = await stripe.checkout.sessions.retrieve(parsed.data.id);
  const settlement = stripeTestSettlement(session, order);
  if (settlement) {
    const settled = await client.rpc(settlement.name, settlement.args);
    if (settled.error) {
      console.error("Unable to settle Stripe test session:", settled.error.code);
      return new Response("Unable to settle test session", { status: 503 });
    }
    revalidatePath("/", "layout");
  }
  return new Response(null, { status: 200 });
}
