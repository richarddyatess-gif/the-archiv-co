import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

const mock = (source) => ({ url: `data:text/javascript,${encodeURIComponent(source)}`, shortCircuit: true });
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "server-only") return mock("export {}");
    if (specifier === "next/cache") return mock("export function revalidatePath() {}");
    if (specifier === "@/lib/auth/config") return mock('export function getAuthConfig() { return { siteUrl: "http://127.0.0.1:3000" }; }');
    if (specifier === "@/lib/artwork/publication") return mock("export function createPublishingClient() { return globalThis.stripeActionTest.database; }");
    if (specifier === "@/lib/checkout/test-owner") return mock('export async function testOwnerDigest() { return "synthetic-owner"; }');
    if (specifier === "@/lib/checkout/stripe-config") return mock(`
      export function stripeTestCheckoutEnabled() { return true; }
      export function stripeTestAutoTaxCheckoutEnabled() { return !!globalThis.stripeActionTest.autoTax; }
      export function getStripeTestAutoTaxCodes() { return { product: "txcd_99999999", shipping: "txcd_92010001" }; }
      export function getStripeTestSecretKey() { return "sk_test_synthetic"; }
    `);
    if (specifier === "@/lib/checkout/stripe-test-order") return mock(`
      export { stripeTestOrderSchema, stripeTestOutcome, stripeTestSettlement, matchesStripeTestSession } from ${JSON.stringify(new URL("../src/lib/checkout/stripe-test-order.ts", import.meta.url).href)};
      export function stripeTestClient() { return globalThis.stripeActionTest.stripe; }
    `);
    if (specifier === "@/lib/checkout/test-order") return nextResolve(new URL("../src/lib/checkout/test-order.ts", import.meta.url).href, context);
    if (specifier === "@/lib/checkout/delivery") return nextResolve(new URL("../src/lib/checkout/delivery.ts", import.meta.url).href, context);
    if (specifier === "@/lib/basket") return nextResolve(new URL("../src/lib/basket.ts", import.meta.url).href, context);
    if (specifier === "@/lib/checkout/quote") return nextResolve(new URL("../src/lib/checkout/quote.ts", import.meta.url).href, context);
    return nextResolve(specifier, context);
  },
});
const { startStripeTestCheckout, cancelStripeTestCheckout, reconcileStripeTestOrder } = await import("../src/app/checkout/stripe-test-actions.ts");
const artworkId = "c1111111-1111-4111-8111-111111111111";
const id = "c4444444-4444-4444-8444-444444444444";
const shippingId = "c3333333-3333-4333-8333-333333333333";
const line = { artworkId, variant: "product", title: "Test sculpture", quantity: 1, unitPrice: 4500 };
const request = {
  id, items: [{ artwork_id: artworkId, variant: "product", quantity: 1 }], region: "uk", shippingId,
  reviewedQuote: { lines: [line], shippingName: "Test delivery", shippingPrice: 550, subtotal: "4500", total: "5050" },
  delivery: { email: "test@example.com", name: "Test Customer", address: "1 Test Street", address2: "",
    city: "Testville", postcode: "TE1 1ST", country: "United Kingdom" },
};

test("sandbox session creation and cancellation preserve stock until Stripe confirms expiry", async () => {
  const calls = [];
  const expiry = Math.floor(Date.now() / 1000) + 2100;
  const order = {
    id, status: "held", createdAt: "2027-01-01T22:00:00Z", expiresAt: "2027-01-01T22:30:00Z",
    region: "uk", shippingName: "Test delivery", shippingPrice: 550, subtotal: "4500", total: "5050",
    lines: [line], sessionExpiresAt: expiry, sessionId: null, holdStatus: "held",
  };
  const session = {
    id: "cs_test_Synthetic", livemode: false, mode: "payment", client_reference_id: id, currency: "gbp",
    amount_total: 5050, expires_at: expiry, status: "open", payment_status: "unpaid",
    url: "https://checkout.stripe.com/c/pay/cs_test_Synthetic",
  };
  const state = {
    order, session,
    database: { rpc: async (name, args) => {
      calls.push({ name, args });
      if (name === "create_experimental_stripe_order" || name === "create_experimental_stripe_order_with_delivery" || name === "get_experimental_stripe_order") {
        return { data: state.order, error: null };
      }
      return { data: null, error: null };
    } },
    stripe: { checkout: { sessions: {
      create: async (params, options) => { calls.push({ name: "create", params, options }); return state.session; },
      retrieve: async () => state.session,
      expire: async () => ({ ...state.session, status: "expired", payment_status: "unpaid" }),
    } } },
  };
  globalThis.stripeActionTest = state;
  try {
    assert.match((await startStripeTestCheckout({
      ...request, delivery: { ...request.delivery, country: "France" },
    })).error, /country/);
    const started = await startStripeTestCheckout(request);
    assert.equal(started.url, session.url);
    assert.deepEqual(calls.find((call) => call.name === "create_experimental_stripe_order_with_delivery").args.p_delivery, request.delivery);
    assert.equal(calls.find((call) => call.name === "create").options.idempotencyKey, `archiv-local-test-${id}`);
    assert.equal(calls.at(-1).name, "attach_experimental_stripe_session");
    state.order = { ...order, sessionId: session.id };
    const cancelled = await cancelStripeTestCheckout(id);
    assert.equal(cancelled.released, true);
    assert.equal(calls.at(-1).args.p_outcome, "released");
    state.session = { ...session, status: "complete", payment_status: "paid" };
    const before = calls.filter((call) => call.name === "settle_experimental_stripe_session").length;
    assert.match((await cancelStripeTestCheckout(id)).error, /may have completed/);
    assert.equal(calls.filter((call) => call.name === "settle_experimental_stripe_session").length, before);
    state.order = { ...order, sessionId: null };
    state.session = { ...session, amount_total: 1 };
    await assert.rejects(startStripeTestCheckout(request), /did not match/);
  } finally {
    delete globalThis.stripeActionTest;
  }
});

test("automatic sandbox tax locks the destination and uses exclusive configured tax codes", async () => {
  const calls = [];
  const expiry = Math.floor(Date.now() / 1000) + 2100;
  const order = {
    id, status: "held", createdAt: "2027-01-01T22:00:00Z", expiresAt: "2027-01-01T22:30:00Z",
    region: "uk", shippingName: "Test delivery", shippingPrice: 550, subtotal: "4500", total: "5050",
    lines: [line], sessionExpiresAt: expiry, sessionId: null, holdStatus: "held", taxCountry: "GB",
  };
  const session = {
    id: "cs_test_Synthetic", livemode: false, mode: "payment", client_reference_id: id, currency: "gbp",
    amount_subtotal: 5050, amount_total: 5050, automatic_tax: { enabled: true },
    shipping_address_collection: { allowed_countries: ["GB"] },
    expires_at: expiry, status: "open", payment_status: "unpaid",
    url: "https://checkout.stripe.com/c/pay/cs_test_Synthetic",
  };
  const state = {
    autoTax: true,
    database: { rpc: async (name, args) => {
      calls.push({ name, args });
      return name === "create_experimental_stripe_tax_order" ? { data: order, error: null } : { data: null, error: null };
    } },
    stripe: { checkout: { sessions: { create: async (params) => { calls.push({ name: "create", params }); return session; } } } },
  };
  const input = { ...request, taxCountry: "GB", delivery: { ...request.delivery, countryCode: "GB" } };
  globalThis.stripeActionTest = state;
  try {
    assert.equal((await startStripeTestCheckout(input)).url, session.url);
    const params = calls.find((call) => call.name === "create").params;
    assert.deepEqual(params.shipping_address_collection.allowed_countries, ["GB"]);
    assert.equal(params.automatic_tax.enabled, true);
    assert.equal(params.line_items[0].price_data.tax_behavior, "exclusive");
    assert.equal(params.line_items[0].price_data.product_data.tax_code, "txcd_99999999");
    assert.equal(params.line_items[1].price_data.product_data.tax_code, "txcd_92010001");
    assert.match((await startStripeTestCheckout({ ...input, taxCountry: "FR" })).error, /country/);
    state.autoTax = false;
    assert.match((await startStripeTestCheckout(input)).error, /unavailable/);
  } finally { delete globalThis.stripeActionTest; }
});

test("a new sandbox order requires delivery details, but legacy orders can still be retried", async () => {
  const legacy = { ...request };
  delete legacy.delivery;
  const state = {
    exists: false,
    database: { rpc: async (name) => {
      if (name === "get_experimental_stripe_order") {
        return state.exists ? { data: state.order, error: null } : { data: null, error: { code: "42501" } };
      }
      return { data: state.order, error: null };
    } },
    stripe: { checkout: { sessions: { retrieve: async () => state.session } } },
  };
  const expiry = Math.floor(Date.now() / 1000) + 2100;
  state.order = {
    id, status: "held", createdAt: "2027-01-01T22:00:00Z", expiresAt: "2027-01-01T22:30:00Z",
    region: "uk", shippingName: "Test delivery", shippingPrice: 550, subtotal: "4500", total: "5050",
    lines: [line], sessionExpiresAt: expiry, sessionId: "cs_test_Synthetic", holdStatus: "held",
  };
  state.session = {
    id: state.order.sessionId, livemode: false, mode: "payment", client_reference_id: id, currency: "gbp",
    amount_total: 5050, expires_at: expiry, status: "open", payment_status: "unpaid",
    url: "https://checkout.stripe.com/c/pay/cs_test_Synthetic",
  };
  globalThis.stripeActionTest = state;
  try {
    assert.match((await startStripeTestCheckout(legacy)).error, /delivery details/);
    state.exists = true;
    assert.equal((await startStripeTestCheckout(legacy)).url, state.session.url);
  } finally {
    delete globalThis.stripeActionTest;
  }
});

test("manual reconciliation settles only verified final session outcomes", async () => {
  const calls = [];
  const order = {
    id, status: "held", createdAt: "2027-01-01T22:00:00Z", expiresAt: "2027-01-01T22:30:00Z",
    region: "uk", shippingName: "Test delivery", shippingPrice: 550, subtotal: "4500", total: "5050",
    lines: [line], sessionExpiresAt: 1798842900, sessionId: "cs_test_Synthetic", holdStatus: "held",
  };
  const session = {
    id: order.sessionId, livemode: false, mode: "payment", client_reference_id: id, currency: "gbp",
    amount_total: 5050, expires_at: order.sessionExpiresAt, status: "open", payment_status: "unpaid",
  };
  const state = {
    order, session,
    database: { rpc: async (name, args) => {
      calls.push({ name, args });
      if (name === "get_experimental_stripe_order") {
        return state.denied ? { data: null, error: { code: "42501" } } : { data: state.order, error: null };
      }
      if (name === "settle_experimental_stripe_session") {
        state.order = { ...state.order, holdStatus: args.p_outcome };
      }
      return { data: null, error: null };
    } },
    stripe: { checkout: { sessions: { retrieve: async () => state.session } } },
  };
  globalThis.stripeActionTest = state;
  try {
    assert.match((await reconcileStripeTestOrder(id)).message, /remains held/);
    assert.equal(calls.filter((call) => call.name === "settle_experimental_stripe_session").length, 0);

    state.session = { ...session, status: "complete", payment_status: "paid", amount_total: 1 };
    await assert.rejects(reconcileStripeTestOrder(id), /did not match/);
    assert.equal(calls.filter((call) => call.name === "settle_experimental_stripe_session").length, 0);

    state.session = { ...session, status: "complete", payment_status: "paid" };
    assert.equal((await reconcileStripeTestOrder(id)).order.holdStatus, "sold");
    assert.equal(calls.at(-2).args.p_outcome, "sold");
    const count = calls.filter((call) => call.name === "settle_experimental_stripe_session").length;
    assert.equal((await reconcileStripeTestOrder(id)).order.holdStatus, "sold");
    assert.equal(calls.filter((call) => call.name === "settle_experimental_stripe_session").length, count);

    state.order = { ...order };
    state.session = { ...session, status: "expired", payment_status: "unpaid" };
    assert.equal((await reconcileStripeTestOrder(id)).order.holdStatus, "released");
    assert.equal(calls.at(-2).args.p_outcome, "released");

    state.order = { ...order, sessionId: null };
    assert.match((await reconcileStripeTestOrder(id)).error, /missing/);
    state.denied = true;
    assert.match((await reconcileStripeTestOrder(id)).error, /could not be found/);
  } finally {
    delete globalThis.stripeActionTest;
  }
});
