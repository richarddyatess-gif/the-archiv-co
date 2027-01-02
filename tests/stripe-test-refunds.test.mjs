import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import Stripe from "stripe";

const mock = (source) => ({ url: `data:text/javascript,${encodeURIComponent(source)}`, shortCircuit: true });
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "server-only") return mock("export {}");
    if (specifier === "next/cache") return mock("export function revalidatePath() {}");
    if (specifier === "next/navigation") return mock(`
      export function redirect(url) { throw new Error("redirect:" + url); }
      export function notFound() { throw new Error("not-found"); }
    `);
    if (specifier === "@/lib/auth/admin") return mock(`
      export async function requireBusinessAdministrator() {
        if (!globalThis.refundTest.admin) throw new Error("unauthorized");
      }
    `);
    if (specifier === "@/lib/artwork/publication") return mock(`
      export function createPublishingClient() { return globalThis.refundTest.database; }
    `);
    if (specifier === "@/lib/checkout/stripe-config") return mock(`
      export function stripeTestCheckoutEnabled() { return globalThis.refundTest.enabled; }
      export function getStripeTestSecretKey() { return "sk_test_synthetic"; }
    `);
    if (specifier === "@/lib/checkout/stripe-test-order") return mock(`
      export { stripeTestOrderSchema, stripeTestOutcome, stripeTestSettlement } from ${JSON.stringify(new URL("../src/lib/checkout/stripe-test-order.ts", import.meta.url).href)};
      export function stripeTestClient() { return globalThis.refundTest.stripe; }
    `);
    if (specifier === "@/lib/checkout/stripe-test-refund") return nextResolve(new URL("../src/lib/checkout/stripe-test-refund.ts", import.meta.url).href, context);
    if (specifier === "@/lib/checkout/test-order") return nextResolve(new URL("../src/lib/checkout/test-order.ts", import.meta.url).href, context);
    if (specifier === "@/lib/checkout/delivery") return nextResolve(new URL("../src/lib/checkout/delivery.ts", import.meta.url).href, context);
    if (specifier === "@/lib/basket") return nextResolve(new URL("../src/lib/basket.ts", import.meta.url).href, context);
    if (specifier === "@/lib/money") return nextResolve(new URL("../src/lib/money.ts", import.meta.url).href, context);
    return nextResolve(specifier, context);
  },
});
const { saveTestRefund } = await import("../src/app/manage/test-orders/actions.ts");
const id = "a1111111-1111-4111-8111-111111111111";
const orderId = "a2222222-2222-4222-8222-222222222222";
const expiry = 1798842900;
const order = {
  id: orderId, status: "held", createdAt: "2027-01-01T22:00:00Z", expiresAt: "2027-01-01T22:30:00Z",
  region: "uk", shippingName: "Test delivery", shippingPrice: 550, subtotal: "4500", total: "5050",
  lines: [{ artworkId: "a3333333-3333-4333-8333-333333333333", variant: "product",
    title: "Test sculpture", quantity: 1, unitPrice: 4500 }],
  sessionExpiresAt: expiry, sessionId: "cs_test_Synthetic", holdStatus: "sold",
};
const session = {
  id: order.sessionId, livemode: false, mode: "payment", client_reference_id: orderId, currency: "gbp",
  amount_total: 5050, expires_at: expiry, status: "complete", payment_status: "paid", payment_intent: "pi_Synthetic",
};
const refund = {
  id: "re_Synthetic", payment_intent: "pi_Synthetic", amount: 1250, currency: "gbp", status: "succeeded",
  metadata: { archiv_test_order: orderId, archiv_test_refund: id },
};

function setup() {
  const calls = [];
  const state = {
    admin: true, enabled: true, session: { ...session }, refund: { ...refund },
    request: { id, orderId, amount: 1250, status: "requested", refundId: null,
      createdAt: Math.floor(Date.now() / 1000), order },
    database: { rpc: async (name, args) => {
      calls.push({ name, args });
      if (name === "reserve_experimental_stripe_refund") return { data: state.request, error: null };
      return { data: null, error: null };
    } },
    stripe: { checkout: { sessions: { retrieve: async () => state.session } }, refunds: {
      create: async (params, options) => {
        calls.push({ name: "create", params, options });
        if (state.stripeError) throw state.stripeError;
        return state.refund;
      },
      retrieve: async () => { calls.push({ name: "retrieve" }); return state.refund; },
    } },
  };
  globalThis.refundTest = state;
  const form = new FormData();
  form.set("id", id); form.set("orderId", orderId); form.set("amount", "12.50");
  return { state, form, calls };
}

test("sandbox refunds require administrator access and a matching paid test session", async () => {
  const { state, form, calls } = setup();
  try {
    state.admin = false;
    await assert.rejects(saveTestRefund(form), /unauthorized/);
    assert.equal(calls.length, 0);
    state.admin = true;
    state.enabled = false;
    await assert.rejects(saveTestRefund(form), /not-found/);
    assert.equal(calls.length, 0);
    state.enabled = true;
    state.session = { ...session, payment_status: "unpaid" };
    await assert.rejects(saveTestRefund(form), /payment is not confirmed/);
    assert.equal(calls.filter((call) => call.name === "create").length, 0);
    state.session = { ...session, amount_total: 1 };
    await assert.rejects(saveTestRefund(form), /did not match/);
    assert.equal(calls.filter((call) => call.name === "create").length, 0);
  } finally { delete globalThis.refundTest; }
});

test("partial refunds use a stable idempotency key and validate Stripe's response", async () => {
  const { state, form, calls } = setup();
  try {
    state.refund = { ...refund, amount: 1 };
    await assert.rejects(saveTestRefund(form), /did not match/);
    assert.equal(calls.filter((call) => call.name === "update_experimental_stripe_refund").length, 0);
    state.refund = { ...refund };
    await assert.rejects(saveTestRefund(form), /notice=refund-succeeded/);
    const create = calls.find((call) => call.name === "create");
    assert.equal(create.options.idempotencyKey, `archiv-local-refund-${id}`);
    assert.equal(create.params.amount, 1250);
    assert.equal(calls.at(-1).args.p_status, "succeeded");
    state.request = { ...state.request, status: "succeeded", refundId: refund.id };
    const count = calls.filter((call) => call.name === "create").length;
    await assert.rejects(saveTestRefund(form), /notice=refund-succeeded/);
    assert.equal(calls.filter((call) => call.name === "create").length, count);
  } finally { delete globalThis.refundTest; }
});

test("sandbox refunds accept only a verified tax-inclusive paid order", async () => {
  const { state, form, calls } = setup();
  const taxOrder = { ...order, taxCountry: "GB", tax: 1000, total: "6050" };
  state.request = { ...state.request, order: taxOrder };
  state.session = {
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
  try {
    state.session.amount_total = 6049;
    await assert.rejects(saveTestRefund(form), /tax or delivery/);
    assert.equal(calls.filter((call) => call.name === "create").length, 0);
    state.session.amount_total = 6050;
    await assert.rejects(saveTestRefund(form), /notice=refund-succeeded/);
    assert.equal(calls.find((call) => call.name === "create").params.amount, 1250);
  } finally { delete globalThis.refundTest; }
});

test("unknown refunds stay reserved and old unresolved requests are not recreated", async () => {
  const { state, form, calls } = setup();
  try {
    state.stripeError = new Stripe.errors.StripeAPIError({ message: "Synthetic failure", type: "api_error" });
    await assert.rejects(saveTestRefund(form), /notice=refund-unknown/);
    assert.equal(calls.filter((call) => call.name === "update_experimental_stripe_refund").length, 0);
    state.stripeError = null;
    state.request = { ...state.request, createdAt: Math.floor(Date.now() / 1000) - 72001 };
    const count = calls.filter((call) => call.name === "create").length;
    await assert.rejects(saveTestRefund(form), /notice=refund-review/);
    assert.equal(calls.filter((call) => call.name === "create").length, count);
    state.request = { ...state.request, status: "pending", refundId: refund.id };
    await assert.rejects(saveTestRefund(form), /notice=refund-succeeded/);
    assert.equal(calls.filter((call) => call.name === "retrieve").length, 1);
  } finally { delete globalThis.refundTest; }
});
