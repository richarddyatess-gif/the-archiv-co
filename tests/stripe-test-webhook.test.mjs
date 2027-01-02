import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import Stripe from "stripe";

const mock = (source) => ({ url: `data:text/javascript,${encodeURIComponent(source)}`, shortCircuit: true });
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "server-only") return mock("export {}");
    if (specifier === "next/cache") return mock("export function revalidatePath() {}");
    if (specifier === "@/lib/artwork/publication") return mock(`
      export function createPublishingClient() { return globalThis.stripeWebhookTest.database; }
    `);
    if (specifier === "@/lib/checkout/stripe-config") return mock(`
      export function stripeTestCheckoutEnabled() { return globalThis.stripeWebhookTest.enabled; }
      export function getStripeTestWebhookSecret() { return "whsec_synthetic"; }
      export function getStripeTestSecretKey() { return "sk_test_synthetic"; }
    `);
    if (specifier === "@/lib/checkout/test-order") return nextResolve(new URL("../src/lib/checkout/test-order.ts", import.meta.url).href, context);
    if (specifier === "@/lib/checkout/delivery") return nextResolve(new URL("../src/lib/checkout/delivery.ts", import.meta.url).href, context);
    if (specifier === "@/lib/basket") return nextResolve(new URL("../src/lib/basket.ts", import.meta.url).href, context);
    if (specifier === "@/lib/checkout/stripe-test-order") return mock(`
      export { stripeTestOrderSchema, stripeTestSettlement } from ${JSON.stringify(new URL("../src/lib/checkout/stripe-test-order.ts", import.meta.url).href)};
      export function stripeTestClient() { return globalThis.stripeWebhookTest.stripe; }
    `);
    return nextResolve(specifier, context);
  },
});
const { POST } = await import("../src/app/api/stripe-test-webhook/route.ts");
const sdk = new Stripe("sk_test_synthetic");
const id = "c4444444-4444-4444-8444-444444444444";
const sessionId = "cs_test_Synthetic";
const order = {
  id, status: "held", createdAt: "2027-01-01T22:00:00Z", expiresAt: "2027-01-01T22:30:00Z",
  region: "uk", shippingName: "Test delivery", shippingPrice: 550, subtotal: "4500", total: "5050",
  lines: [{ artworkId: "c1111111-1111-4111-8111-111111111111", variant: "product",
    title: "Test sculpture", quantity: 1, unitPrice: 4500 }],
  sessionExpiresAt: 1798842900, sessionId, holdStatus: "held",
};
const session = {
  id: sessionId, livemode: false, mode: "payment", client_reference_id: id,
  currency: "gbp", amount_total: 5050, expires_at: order.sessionExpiresAt,
  status: "complete", payment_status: "paid",
};

function request(event, signature = true) {
  const body = JSON.stringify(event);
  const header = signature ? sdk.webhooks.generateTestHeaderString({ payload: body, secret: "whsec_synthetic" }) : "invalid";
  return new Request("http://127.0.0.1:3000/api/stripe-test-webhook", {
    method: "POST", headers: { "stripe-signature": header }, body,
  });
}
const event = { id: "evt_synthetic", type: "checkout.session.completed", livemode: false, data: { object: { id: sessionId } } };

test("signed sandbox events settle only matching authoritative payment states", async () => {
  const calls = [];
  const state = {
    enabled: true, session: { ...session },
    database: { rpc: async (name, args) => {
      calls.push({ name, args });
      return name === "get_experimental_stripe_session" ? { data: state.order ?? order, error: null } : { data: "sold", error: null };
    } },
  };
  globalThis.stripeWebhookTest = state;
  const original = sdk.checkout.sessions.retrieve;
  sdk.checkout.sessions.retrieve = async () => state.session;
  state.stripe = sdk;
  try {
    const invalid = await POST(request(event, false));
    assert.equal(invalid.status, 400);
    assert.equal(calls.length, 0);
    assert.equal((await POST(request({ ...event, livemode: true }))).status, 400);
    assert.equal(calls.length, 0);
    state.session = { ...session, payment_status: "unpaid" };
    assert.equal((await POST(request(event))).status, 200);
    assert.equal(calls.filter((call) => call.name === "settle_experimental_stripe_session").length, 0);
    state.session = { ...session };
    assert.equal((await POST(request(event))).status, 200);
    assert.equal(calls.at(-1).args.p_outcome, "sold");
    state.session = { ...session, status: "expired", payment_status: "unpaid" };
    assert.equal((await POST(request({ ...event, type: "checkout.session.expired" }))).status, 200);
    assert.equal(calls.at(-1).args.p_outcome, "released");
    state.session = { ...session, amount_total: 1 };
    const before = calls.filter((call) => call.name === "settle_experimental_stripe_session").length;
    await assert.rejects(POST(request(event)), /did not match/);
    assert.equal(calls.filter((call) => call.name === "settle_experimental_stripe_session").length, before);
  } finally {
    sdk.checkout.sessions.retrieve = original;
    delete globalThis.stripeWebhookTest;
  }
});

test("paid automatic-tax sessions settle the final amount and Stripe delivery atomically", async () => {
  const calls = [];
  const taxOrder = { ...order, taxCountry: "GB" };
  const taxSession = {
    ...session, amount_subtotal: 5050, amount_total: 6050,
    automatic_tax: { enabled: true, status: "complete" },
    shipping_address_collection: { allowed_countries: ["GB"] },
    total_details: { amount_tax: 1000, amount_discount: 0, amount_shipping: 0 },
    customer_details: { email: "test@example.com" },
    collected_information: { shipping_details: {
      name: "Test Customer", address: { line1: "2 Stripe Street", line2: null, city: "Testville",
        postal_code: "TE1 1ST", state: null, country: "GB" },
    } },
  };
  const state = {
    enabled: true, order: taxOrder, session: taxSession,
    database: { rpc: async (name, args) => {
      calls.push({ name, args });
      return name === "get_experimental_stripe_session" ? { data: state.order, error: null } : { data: "sold", error: null };
    } },
    stripe: sdk,
  };
  globalThis.stripeWebhookTest = state;
  const original = sdk.checkout.sessions.retrieve;
  sdk.checkout.sessions.retrieve = async () => state.session;
  try {
    assert.equal((await POST(request(event))).status, 200);
    assert.equal(calls.at(-1).name, "settle_experimental_stripe_tax_session");
    assert.equal(calls.at(-1).args.p_tax, 1000);
    assert.equal(calls.at(-1).args.p_total, 6050);
    assert.equal(calls.at(-1).args.p_delivery.address, "2 Stripe Street");
    state.order = { ...taxOrder, holdStatus: "sold", tax: 1000, total: "6050" };
    assert.equal((await POST(request(event))).status, 200);
    assert.equal(calls.at(-1).name, "settle_experimental_stripe_tax_session");
    const count = calls.filter((call) => call.name === "settle_experimental_stripe_tax_session").length;
    state.session = { ...taxSession, amount_total: 6049 };
    await assert.rejects(POST(request(event)), /tax or delivery/);
    state.session = { ...taxSession, collected_information: { shipping_details: {
      ...taxSession.collected_information.shipping_details,
      address: { ...taxSession.collected_information.shipping_details.address, country: "FR" },
    } } };
    await assert.rejects(POST(request(event)), /tax or delivery/);
    state.session = { ...taxSession, automatic_tax: { enabled: true, status: "failed" } };
    await assert.rejects(POST(request(event)), /tax or delivery/);
    assert.equal(calls.filter((call) => call.name === "settle_experimental_stripe_tax_session").length, count);
    state.session = { ...taxSession, status: "expired", payment_status: "unpaid" };
    assert.equal((await POST(request({ ...event, type: "checkout.session.expired" }))).status, 200);
    assert.equal(calls.at(-1).args.p_outcome, "released");
  } finally {
    sdk.checkout.sessions.retrieve = original;
    delete globalThis.stripeWebhookTest;
  }
});
