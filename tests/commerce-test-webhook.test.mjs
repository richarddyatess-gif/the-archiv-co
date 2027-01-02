import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import Stripe from "stripe";

const mock = (source) => ({ url: `data:text/javascript,${encodeURIComponent(source)}`, shortCircuit: true });
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "server-only") return mock("export {}");
    if (specifier === "next/cache") return mock("export function revalidatePath() {}");
    if (specifier === "@/lib/artwork/publication") return mock("export function createPublishingClient() { return globalThis.commerceWebhook.database; }");
    if (specifier === "@/lib/checkout/stripe-config") return mock(`
      export function commerceTestFoundationEnabled() { return globalThis.commerceWebhook.enabled; }
      export function getCommerceTestWebhookSecret() { return "whsec_synthetic"; }
      export function stripeTestCheckoutEnabled() { return true; }
      export function getStripeTestSecretKey() { return "sk_test_synthetic"; }
    `);
    if (specifier === "@/lib/checkout/stripe-test-order") return mock(`
      export { stripeTestShippingDelivery } from ${JSON.stringify(new URL("../src/lib/checkout/stripe-test-order.ts", import.meta.url).href)};
      export function stripeTestClient() { return globalThis.commerceWebhook.stripe; }
    `);
    if (specifier === "@/lib/checkout/commerce-test-settlement") return nextResolve(new URL("../src/lib/checkout/commerce-test-settlement.ts", import.meta.url).href, context);
    if (specifier === "@/lib/checkout/test-order") return nextResolve(new URL("../src/lib/checkout/test-order.ts", import.meta.url).href, context);
    if (specifier === "@/lib/checkout/delivery") return nextResolve(new URL("../src/lib/checkout/delivery.ts", import.meta.url).href, context);
    if (specifier === "@/lib/basket") return nextResolve(new URL("../src/lib/basket.ts", import.meta.url).href, context);
    return nextResolve(specifier, context);
  },
});
const { POST } = await import("../src/app/api/commerce-test-webhook/route.ts");
const sdk = new Stripe("sk_test_synthetic");
const id = "d0000000-0000-4000-8000-000000000001";
const sessionId = "cs_test_Synthetic";
const order = { id, status: "held", countryCode: "GB", subtotal: "4500", shippingPrice: 550,
  sessionExpiresAt: 1798842900, sessionId };
const session = {
  id: sessionId, livemode: false, mode: "payment", client_reference_id: id, currency: "gbp",
  expires_at: order.sessionExpiresAt, metadata: { archiv_flow: "commerce_foundation_v1" },
  automatic_tax: { enabled: false }, payment_method_types: ["card"],
  shipping_address_collection: { allowed_countries: ["GB"] }, amount_subtotal: 5050, amount_total: 5050,
  total_details: { amount_discount: 0, amount_tax: 0, amount_shipping: 0 },
  status: "complete", payment_status: "paid", payment_intent: "pi_Synthetic",
  customer_details: { email: "test@example.com" },
  collected_information: { shipping_details: { name: "Test Customer", address: {
    line1: "2 Stripe Street", line2: null, city: "Testville", postal_code: "TE1 1ST", state: null, country: "GB",
  } } },
};
const intent = { id: "pi_Synthetic", livemode: false, status: "succeeded", currency: "gbp", amount: 5050, amount_received: 5050 };
const event = { id: "evt_synthetic", type: "checkout.session.completed", livemode: false,
  data: { object: { id: sessionId, metadata: { archiv_flow: "commerce_foundation_v1" } } } };

function request(payload, valid = true) {
  const body = JSON.stringify(payload);
  const signature = valid ? sdk.webhooks.generateTestHeaderString({ payload: body, secret: "whsec_synthetic" }) : "invalid";
  return new Request("http://127.0.0.1:3000/api/commerce-test-webhook", {
    method: "POST", headers: { "stripe-signature": signature }, body,
  });
}

test("sandbox webhook validates signature, session, intent and delivery before settlement", async () => {
  const calls = [];
  const state = {
    enabled: true, session: { ...session }, intent: { ...intent },
    database: { rpc: async (name, args) => {
      calls.push({ name, args });
      return name === "get_commerce_order_session" ? { data: order, error: state.lookupError ?? null } : { data: "paid", error: null };
    } }, stripe: sdk,
  };
  globalThis.commerceWebhook = state;
  const originalSession = sdk.checkout.sessions.retrieve;
  const originalIntent = sdk.paymentIntents.retrieve;
  sdk.checkout.sessions.retrieve = async () => state.session;
  sdk.paymentIntents.retrieve = async () => state.intent;
  try {
    assert.equal((await POST(request(event, false))).status, 400);
    assert.equal((await POST(request({ ...event, livemode: true }))).status, 400);
    assert.equal((await POST(request({ ...event, data: { object: { id: sessionId, metadata: {} } } }))).status, 200);
    assert.equal(calls.length, 0);
    assert.equal((await POST(request(event))).status, 200);
    assert.equal(calls.at(-1).name, "settle_commerce_order_paid");
    assert.equal(calls.at(-1).args.p_delivery.countryCode, "GB");
    assert.equal((await POST(request({ ...event, type: "checkout.session.expired" }))).status, 200);
    assert.equal(calls.at(-1).name, "settle_commerce_order_paid");
    const settled = calls.filter((call) => call.name === "settle_commerce_order_paid").length;
    for (const invalid of [
      { ...session, amount_total: 1 },
      { ...session, client_reference_id: "d0000000-0000-4000-8000-000000000002" },
      { ...session, expires_at: session.expires_at + 1 },
      { ...session, currency: "usd" },
      { ...session, livemode: true },
      { ...session, payment_method_types: ["card", "link"] },
      { ...session, automatic_tax: { enabled: true } },
      { ...session, collected_information: { shipping_details: { ...session.collected_information.shipping_details,
        address: { ...session.collected_information.shipping_details.address, country: "FR" } } } },
    ]) {
      state.session = invalid;
      await assert.rejects(POST(request(event)), /does not match/);
    }
    state.session = session;
    state.intent = { ...intent, amount_received: 1 };
    await assert.rejects(POST(request(event)), /payment intent/);
    assert.equal(calls.filter((call) => call.name === "settle_commerce_order_paid").length, settled);
    state.intent = intent;
    state.lookupError = { code: "42501" };
    await assert.rejects(POST(request(event)), /not ready/);
    state.lookupError = null;
    state.session = { ...session, status: "expired", payment_status: "unpaid" };
    assert.equal((await POST(request({ ...event, type: "checkout.session.expired" }))).status, 200);
    assert.equal(calls.at(-1).name, "release_commerce_order");
    state.session = { ...session, status: "open", payment_status: "unpaid" };
    const before = calls.filter((call) => call.name === "release_commerce_order").length;
    assert.equal((await POST(request(event))).status, 200);
    assert.equal(calls.filter((call) => call.name === "release_commerce_order").length, before);
    state.enabled = false;
    assert.equal((await POST(request(event))).status, 404);
  } finally {
    sdk.checkout.sessions.retrieve = originalSession;
    sdk.paymentIntents.retrieve = originalIntent;
    delete globalThis.commerceWebhook;
  }
});
