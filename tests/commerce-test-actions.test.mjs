import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

const mock = (source) => ({ url: `data:text/javascript,${encodeURIComponent(source)}`, shortCircuit: true });
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "server-only") return mock("export {}");
    if (specifier === "next/cache") return mock("export function revalidatePath() {}");
    if (specifier === "@/lib/artwork/publication") return mock("export function createPublishingClient() { return globalThis.commerceAction.database; }");
    if (specifier === "@/lib/auth/server") return mock(`
      export async function createAuthClient() {
        return { auth: { getUser: async () => ({ data: { user: globalThis.commerceAction.user }, error: null }) } };
      }
    `);
    if (specifier === "@/lib/auth/config") return mock('export function getAuthConfig() { return { siteUrl: "http://127.0.0.1:3000" }; }');
    if (specifier === "@/lib/checkout/stripe-config") return mock("export function commerceTestFoundationEnabled() { return globalThis.commerceAction.enabled; }");
    if (specifier === "@/lib/checkout/stripe-test-order") return mock("export function stripeTestClient() { return globalThis.commerceAction.stripe; }");
    if (specifier === "@/lib/checkout/commerce-test-settlement") return mock(`
      export const commerceTestFlow = "commerce_foundation_v1";
      export function assertCommerceTestSession(session, order) {
        if (session.id !== order.sessionId) throw new Error("session mismatch");
      }
      export async function reconcileCommerceTestSession() { return globalThis.commerceAction.outcome; }
    `);
    if (specifier === "@/lib/checkout/commerce-test-customer") return nextResolve(new URL("../src/lib/checkout/commerce-test-customer.ts", import.meta.url).href, context);
    if (specifier === "@/lib/checkout/quote") return nextResolve(new URL("../src/lib/checkout/quote.ts", import.meta.url).href, context);
    if (specifier === "@/lib/basket") return nextResolve(new URL("../src/lib/basket.ts", import.meta.url).href, context);
    return nextResolve(specifier, context);
  },
});
const { reserveCommerceTestOrder, openCommerceTestOrder, cancelCommerceTestOrder, checkCommerceTestOrder } =
  await import("../src/app/checkout/commerce-test-actions.ts");
const userId = "a0000000-0000-4000-8000-000000000001";
const otherId = "a0000000-0000-4000-8000-000000000002";
const id = "d0000000-0000-4000-8000-000000000001";
const artworkId = "b0000000-0000-4000-8000-000000000001";
const shippingId = "c0000000-0000-4000-8000-000000000001";
const line = { artworkId, variant: "product", title: "Test sculpture", quantity: 1, unitPrice: 4500 };
const request = {
  id, expectedUser: userId, items: [{ artwork_id: artworkId, variant: "product", quantity: 1 }],
  region: "uk", shippingId,
  reviewedQuote: { lines: [line], shippingName: "Test delivery", shippingPrice: 550, subtotal: "4500", total: "5050" },
};

test("account sandbox actions use verified ownership and persist a creation marker before Stripe", async () => {
  const calls = [];
  const expiry = Math.floor(Date.now() / 1000) + 2100;
  const order = {
    id, status: "held", countryCode: "GB", subtotal: "4500", shippingName: "Test delivery",
    shippingPrice: 550, sessionExpiresAt: expiry, sessionId: null, createdAt: "2027-01-01", lines: [line],
  };
  const session = { id: "cs_test_Synthetic", expires_at: expiry, status: "open", payment_status: "unpaid",
    url: "https://checkout.stripe.com/c/pay/cs_test_Synthetic" };
  const state = {
    enabled: true, user: { id: userId }, order, outcome: "paid",
    database: { rpc: async (name, args) => {
      calls.push({ name, args });
      if (name === "get_commerce_customer_order") return { data: state.order, error: null };
      if (name === "reserve_commerce_order") return { data: { id, status: "held" }, error: null };
      if (name === "begin_commerce_checkout_session" && state.beginError) return { error: state.beginError };
      if (name === "release_commerce_order" && state.releaseError) return { error: state.releaseError };
      return { data: null, error: null };
    } },
    stripe: { checkout: { sessions: {
      create: async (params, options) => { calls.push({ name: "create", params, options }); return session; },
      retrieve: async () => session,
      expire: async () => ({ ...session, status: "expired" }),
    } } },
  };
  globalThis.commerceAction = state;
  try {
    await assert.rejects(reserveCommerceTestOrder({ ...request, expectedUser: otherId }), /session changed/);
    assert.equal(calls.length, 0);
    assert.equal((await reserveCommerceTestOrder({ ...request, customerId: otherId })).id, id);
    assert.equal(calls.at(-1).args.p_customer_id, userId);
    calls.length = 0;
    assert.equal((await openCommerceTestOrder(userId, id)).url, session.url);
    assert.deepEqual(calls.map((call) => call.name), [
      "get_commerce_customer_order", "begin_commerce_checkout_session", "create", "attach_commerce_checkout_session",
    ]);
    assert.equal(calls[2].options.idempotencyKey, `archiv-commerce-test-${id}`);
    calls.length = 0;
    state.beginError = { code: "22023" };
    assert.match((await openCommerceTestOrder(userId, id)).error, /no longer held/);
    assert.equal(calls.some((call) => call.name === "create"), false);
    state.beginError = null;
    state.releaseError = { code: "22023" };
    assert.match((await cancelCommerceTestOrder(userId, id)).error, /remains held/);
    state.releaseError = null;
    assert.equal((await cancelCommerceTestOrder(userId, id)).status, "released");
    state.order = { ...order, sessionId: session.id };
    assert.equal((await checkCommerceTestOrder(userId, id)).status, "paid");
    state.enabled = false;
    await assert.rejects(checkCommerceTestOrder(userId, id), /unavailable/);
  } finally {
    delete globalThis.commerceAction;
  }
});
