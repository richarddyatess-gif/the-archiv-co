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
        if (!globalThis.adminRecoveryTest.admin) throw new Error("unauthorized");
      }
    `);
    if (specifier === "@/lib/artwork/publication") return mock(`
      export function createPublishingClient() { return globalThis.adminRecoveryTest.database; }
    `);
    if (specifier === "@/lib/checkout/stripe-config") return mock(`
      export function stripeTestCheckoutEnabled() { return globalThis.adminRecoveryTest.enabled; }
      export function getStripeTestSecretKey() { return "sk_test_synthetic"; }
    `);
    if (specifier === "@/lib/checkout/stripe-test-order") return mock(`
      export { stripeTestOrderSchema, stripeTestOutcome, stripeTestSettlement } from ${JSON.stringify(new URL("../src/lib/checkout/stripe-test-order.ts", import.meta.url).href)};
      export function stripeTestClient() { return globalThis.adminRecoveryTest.stripe; }
    `);
    if (specifier === "@/lib/checkout/stripe-test-refund") return nextResolve(new URL("../src/lib/checkout/stripe-test-refund.ts", import.meta.url).href, context);
    if (specifier === "@/lib/checkout/test-order") return nextResolve(new URL("../src/lib/checkout/test-order.ts", import.meta.url).href, context);
    if (specifier === "@/lib/checkout/delivery") return nextResolve(new URL("../src/lib/checkout/delivery.ts", import.meta.url).href, context);
    if (specifier === "@/lib/basket") return nextResolve(new URL("../src/lib/basket.ts", import.meta.url).href, context);
    if (specifier === "@/lib/money") return nextResolve(new URL("../src/lib/money.ts", import.meta.url).href, context);
    return nextResolve(specifier, context);
  },
});
const { reconcileTestOrder } = await import("../src/app/manage/test-orders/actions.ts");
const id = "a2222222-2222-4222-8222-222222222222";
const order = {
  id, status: "held", createdAt: "2027-01-01T22:00:00Z", expiresAt: "2027-01-01T22:30:00Z",
  region: "uk", shippingName: "Test delivery", shippingPrice: 550, subtotal: "4500", total: "5050",
  lines: [{ artworkId: "a3333333-3333-4333-8333-333333333333", variant: "product",
    title: "Test sculpture", quantity: 1, unitPrice: 4500 }],
  sessionExpiresAt: 1798842900, sessionId: "cs_test_Synthetic", holdStatus: "held",
};
const session = {
  id: order.sessionId, livemode: false, mode: "payment", client_reference_id: id, currency: "gbp",
  amount_total: 5050, expires_at: order.sessionExpiresAt, status: "open", payment_status: "unpaid",
};

function setup() {
  const calls = [];
  const state = {
    admin: true, enabled: true, order: { ...order }, session: { ...session },
    database: { rpc: async (name, args) => {
      calls.push({ name, args });
      if (name === "get_experimental_stripe_admin_order") return { data: state.order, error: null };
      return { data: null, error: null };
    } },
    stripe: { checkout: { sessions: { retrieve: async () => {
      if (state.stripeError) throw state.stripeError;
      return state.session;
    } } } },
  };
  globalThis.adminRecoveryTest = state;
  const form = new FormData();
  form.set("id", id);
  return { state, form, calls };
}

test("administrator recovery rejects unauthorized access and holds uncertain orders", async () => {
  const { state, form, calls } = setup();
  try {
    state.admin = false;
    await assert.rejects(reconcileTestOrder(form), /unauthorized/);
    assert.equal(calls.length, 0);
    state.admin = true; state.enabled = false;
    await assert.rejects(reconcileTestOrder(form), /not-found/);
    assert.equal(calls.length, 0);
    state.enabled = true;
    await assert.rejects(reconcileTestOrder(form), /reconcile-pending/);
    assert.equal(calls.filter((call) => call.name.startsWith("settle_")).length, 0);
    state.order = { ...order, sessionId: null };
    await assert.rejects(reconcileTestOrder(form), /reconcile-missing/);
    state.order = { ...order };
    state.stripeError = new Stripe.errors.StripeAPIError({ message: "Synthetic failure", type: "api_error" });
    await assert.rejects(reconcileTestOrder(form), /reconcile-unavailable/);
    assert.equal(calls.filter((call) => call.name.startsWith("settle_")).length, 0);
  } finally { delete globalThis.adminRecoveryTest; }
});

test("administrator recovery settles only matching paid or expired sessions", async () => {
  const { state, form, calls } = setup();
  try {
    state.session = { ...session, status: "complete", payment_status: "paid", amount_total: 1 };
    await assert.rejects(reconcileTestOrder(form), /did not match/);
    assert.equal(calls.filter((call) => call.name.startsWith("settle_")).length, 0);
    state.session = { ...session, status: "complete", payment_status: "paid" };
    await assert.rejects(reconcileTestOrder(form), /reconcile-settled/);
    assert.equal(calls.at(-1).args.p_outcome, "sold");
    state.session = { ...session, status: "expired", payment_status: "unpaid" };
    await assert.rejects(reconcileTestOrder(form), /reconcile-settled/);
    assert.equal(calls.at(-1).args.p_outcome, "released");
    state.order = { ...order, holdStatus: "sold" };
    const count = calls.filter((call) => call.name.startsWith("settle_")).length;
    await assert.rejects(reconcileTestOrder(form), /reconcile-settled/);
    assert.equal(calls.filter((call) => call.name.startsWith("settle_")).length, count);
  } finally { delete globalThis.adminRecoveryTest; }
});

test("administrator recovery uses atomic tax and delivery settlement", async () => {
  const { state, form, calls } = setup();
  state.order = { ...order, taxCountry: "GB" };
  state.session = {
    ...session, status: "complete", payment_status: "paid", amount_subtotal: 5050, amount_total: 6050,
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
    await assert.rejects(reconcileTestOrder(form), /reconcile-settled/);
    assert.equal(calls.at(-1).name, "settle_experimental_stripe_tax_session");
    assert.equal(calls.at(-1).args.p_tax, 1000);
    assert.equal(calls.at(-1).args.p_delivery.countryCode, "GB");
  } finally { delete globalThis.adminRecoveryTest; }
});
