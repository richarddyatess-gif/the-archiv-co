import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import Stripe from "stripe";

const mock = (source) => ({ url: `data:text/javascript,${encodeURIComponent(source)}`, shortCircuit: true });
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "server-only") return mock("export {}");
    if (specifier === "next/navigation") return mock('export function notFound() { throw new Error("not-found"); }');
    if (specifier === "@/lib/auth/admin") return mock(`
      export async function requireBusinessAdministrator() {
        if (!globalThis.taxTest.admin) throw new Error("unauthorized");
      }
    `);
    if (specifier === "@/lib/checkout/stripe-config") return mock(`
      export function stripeTestTaxEnabled() { return globalThis.taxTest.enabled; }
    `);
    if (specifier === "@/lib/checkout/stripe-test-order") return mock(`
      export function stripeTestClient() { return globalThis.taxTest.stripe; }
    `);
    if (specifier === "@/lib/money") return nextResolve(new URL("../src/lib/money.ts", import.meta.url).href, context);
    return nextResolve(specifier, context);
  },
});
const { calculateSandboxTax } = await import("../src/app/manage/test-orders/tax-actions.ts");

function setup() {
  const calls = [];
  const state = {
    admin: true, enabled: true,
    result: { livemode: false, currency: "gbp", tax_amount_inclusive: 0, tax_amount_exclusive: 210, amount_total: 1260 },
    stripe: { tax: { calculations: { create: async (params) => {
      calls.push(params);
      if (state.failure) throw state.failure;
      return state.result;
    } } } },
  };
  globalThis.taxTest = state;
  const form = new FormData();
  for (const [key, value] of Object.entries({
    country: "gb", line1: "1 Test Street", city: "Testville", state: "", postcode: "TE1 1ST",
    productTaxCode: "txcd_99999999", productAmount: "10.00", shippingAmount: "0.50",
  })) form.set(key, value);
  return { state, form, calls };
}
const previous = { error: "", calculation: null };

test("sandbox tax requires administrator access and explicit test configuration", async () => {
  const { state, form, calls } = setup();
  try {
    state.admin = false;
    await assert.rejects(calculateSandboxTax(previous, form), /unauthorized/);
    state.admin = true;
    state.enabled = false;
    await assert.rejects(calculateSandboxTax(previous, form), /not-found/);
    assert.equal(calls.length, 0);
  } finally { delete globalThis.taxTest; }
});

test("sandbox tax adds exclusive tax and rejects invalid or mismatched calculations", async () => {
  const { state, form, calls } = setup();
  try {
    const result = await calculateSandboxTax(previous, form);
    assert.deepEqual(result.calculation, { subtotal: 1000, shipping: 50, tax: 210, total: 1260 });
    assert.equal(calls[0].customer_details.address.country, "GB");
    assert.equal(calls[0].line_items[0].tax_behavior, "exclusive");
    assert.equal(calls[0].shipping_cost.tax_behavior, "exclusive");
    form.set("productTaxCode", "invalid");
    assert.match((await calculateSandboxTax(previous, form)).error, /Check/);
    assert.equal(calls.length, 1);
    form.set("productTaxCode", "txcd_99999999");
    state.result = { ...state.result, livemode: true };
    await assert.rejects(calculateSandboxTax(previous, form), /did not match/);
    state.result = { ...state.result, livemode: false, amount_total: 1 };
    await assert.rejects(calculateSandboxTax(previous, form), /did not match/);
    state.result = { ...state.result, tax_amount_exclusive: -1, amount_total: 1049 };
    await assert.rejects(calculateSandboxTax(previous, form), /did not match/);
    state.failure = new Stripe.errors.StripeAPIError({ message: "Synthetic failure", type: "api_error" });
    assert.match((await calculateSandboxTax(previous, form)).error, /could not calculate/);
  } finally { delete globalThis.taxTest; }
});
