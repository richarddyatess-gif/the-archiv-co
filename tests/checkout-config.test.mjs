import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "server-only") return { url: "data:text/javascript,export{}", shortCircuit: true };
    if (specifier === "@/lib/artwork/config") return nextResolve(new URL("../src/lib/artwork/config.ts", import.meta.url).href, context);
    if (specifier === "@/lib/auth/config") return nextResolve(new URL("../src/lib/auth/config.ts", import.meta.url).href, context);
    if (specifier === "@/lib/checkout/config") return nextResolve(new URL("../src/lib/checkout/config.ts", import.meta.url).href, context);
    return nextResolve(specifier, context);
  },
});
const { checkoutPreviewEnabled, testOrdersEnabled } = await import("../src/lib/checkout/config.ts");
const { stripeTestConnectionEnabled, getStripeTestSecretKey, stripeTestCheckoutEnabled, stripeTestTaxEnabled, stripeTestAutoTaxCheckoutEnabled,
  commerceTestFoundationEnabled, getCommerceTestWebhookSecret } = await import("../src/lib/checkout/stripe-config.ts");

test("checkout preview is explicitly local-only and disabled by default", () => {
  const names = ["CHECKOUT_TEST_ORDERS_ENABLED", "CHECKOUT_PREVIEW_ENABLED", "NODE_ENV", "SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY", "SITE_URL", "BASKET_ENABLED", "NATIVE_CATALOG_ENABLED"];
  const original = Object.fromEntries(names.map((name) => [name, process.env[name]]));
  try {
    delete process.env.CHECKOUT_PREVIEW_ENABLED;
    delete process.env.CHECKOUT_TEST_ORDERS_ENABLED;
    assert.equal(checkoutPreviewEnabled(), false);
    assert.equal(testOrdersEnabled(), false);
    process.env.CHECKOUT_TEST_ORDERS_ENABLED = "true";
    assert.throws(() => testOrdersEnabled(), /require the local checkout preview/);
    Object.assign(process.env, {
      CHECKOUT_PREVIEW_ENABLED: "true", NODE_ENV: "production",
      SUPABASE_URL: "http://127.0.0.1:54321", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_example",
      SITE_URL: "http://127.0.0.1:3000", BASKET_ENABLED: "true", NATIVE_CATALOG_ENABLED: "true",
    });

    assert.throws(() => checkoutPreviewEnabled(), /requires development mode/);
    assert.throws(() => testOrdersEnabled(), /requires development mode/);
    process.env.NODE_ENV = "development";
    process.env.SUPABASE_URL = "https://example.test";
    assert.throws(() => checkoutPreviewEnabled(), /local test database/);
    assert.throws(() => testOrdersEnabled(), /local test database/);
    process.env.SUPABASE_URL = "http://127.0.0.1:54321";
    assert.equal(checkoutPreviewEnabled(), true);
    assert.equal(testOrdersEnabled(), true);
  } finally {
    for (const name of names) {
      if (original[name] === undefined) delete process.env[name];
      else process.env[name] = original[name];
    }
  }
});

test("Stripe connection checks are disabled by default and accept only local test configuration", () => {
  const names = ["STRIPE_TEST_CONNECTION_ENABLED", "STRIPE_TEST_SECRET_KEY", "STRIPE_TEST_CHECKOUT_ENABLED",
    "STRIPE_TEST_WEBHOOK_SECRET", "STRIPE_TEST_TAX_ENABLED", "STRIPE_TEST_AUTO_TAX_CHECKOUT_ENABLED",
    "STRIPE_TEST_AUTO_TAX_PRODUCT_CODE", "STRIPE_TEST_AUTO_TAX_SHIPPING_CODE", "CHECKOUT_TEST_ORDERS_ENABLED",
    "CHECKOUT_PREVIEW_ENABLED", "NODE_ENV", "SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY", "SITE_URL",
    "BASKET_ENABLED", "NATIVE_CATALOG_ENABLED", "COMMERCE_TEST_FOUNDATION_ENABLED", "COMMERCE_TEST_WEBHOOK_SECRET"];
  const original = Object.fromEntries(names.map((name) => [name, process.env[name]]));
  try {
    delete process.env.STRIPE_TEST_CONNECTION_ENABLED;
    delete process.env.STRIPE_TEST_CHECKOUT_ENABLED;
    delete process.env.STRIPE_TEST_TAX_ENABLED;
    delete process.env.STRIPE_TEST_AUTO_TAX_CHECKOUT_ENABLED;
    delete process.env.COMMERCE_TEST_FOUNDATION_ENABLED;
    delete process.env.COMMERCE_TEST_WEBHOOK_SECRET;
    assert.equal(stripeTestConnectionEnabled(), false);
    assert.equal(stripeTestCheckoutEnabled(), false);
    assert.equal(stripeTestTaxEnabled(), false);
    assert.equal(stripeTestAutoTaxCheckoutEnabled(), false);
    assert.equal(commerceTestFoundationEnabled(), false);
    process.env.STRIPE_TEST_AUTO_TAX_CHECKOUT_ENABLED = "true";
    assert.throws(() => stripeTestAutoTaxCheckoutEnabled(), /local Stripe Tax sandbox/);
    process.env.STRIPE_TEST_TAX_ENABLED = "true";
    assert.throws(() => stripeTestTaxEnabled(), /local sandbox checkout/);
    assert.throws(() => getStripeTestSecretKey(), /unavailable/);
    Object.assign(process.env, {
      STRIPE_TEST_CONNECTION_ENABLED: "true", CHECKOUT_TEST_ORDERS_ENABLED: "true",
      CHECKOUT_PREVIEW_ENABLED: "true", NODE_ENV: "development",
      SUPABASE_URL: "http://127.0.0.1:54321", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_example",
      SITE_URL: "http://127.0.0.1:3000", BASKET_ENABLED: "true", NATIVE_CATALOG_ENABLED: "true",
    });
    delete process.env.STRIPE_TEST_SECRET_KEY;
    assert.equal(getStripeTestSecretKey(), null);
    process.env.STRIPE_TEST_SECRET_KEY = "sk_live_synthetic";
    assert.throws(() => getStripeTestSecretKey(), /test-mode/);
    process.env.STRIPE_TEST_SECRET_KEY = "sk_test_synthetic";
    assert.equal(getStripeTestSecretKey(), "sk_test_synthetic");
    process.env.STRIPE_TEST_SECRET_KEY = "rk_test_synthetic";
    assert.equal(getStripeTestSecretKey(), "rk_test_synthetic");
    process.env.STRIPE_TEST_CHECKOUT_ENABLED = "true";
    delete process.env.STRIPE_TEST_WEBHOOK_SECRET;
    assert.throws(() => stripeTestCheckoutEnabled(), /webhook signing secret/);
    process.env.STRIPE_TEST_WEBHOOK_SECRET = "whsec_synthetic";
    assert.equal(stripeTestCheckoutEnabled(), true);
    process.env.COMMERCE_TEST_FOUNDATION_ENABLED = "true";
    assert.throws(() => commerceTestFoundationEnabled(), /own local webhook signing secret/);
    process.env.COMMERCE_TEST_WEBHOOK_SECRET = "whsec_foundation";
    assert.equal(commerceTestFoundationEnabled(), true);
    assert.equal(getCommerceTestWebhookSecret(), "whsec_foundation");
    assert.equal(stripeTestTaxEnabled(), true);
    delete process.env.STRIPE_TEST_AUTO_TAX_PRODUCT_CODE;
    delete process.env.STRIPE_TEST_AUTO_TAX_SHIPPING_CODE;
    assert.throws(() => stripeTestAutoTaxCheckoutEnabled(), /tax codes/);
    process.env.STRIPE_TEST_AUTO_TAX_PRODUCT_CODE = "txcd_99999999";
    process.env.STRIPE_TEST_AUTO_TAX_SHIPPING_CODE = "txcd_92010001";
    assert.equal(stripeTestAutoTaxCheckoutEnabled(), true);
    process.env.SITE_URL = "https://example.test";
    assert.throws(() => stripeTestConnectionEnabled(), /local site/);
    process.env.SITE_URL = "http://127.0.0.1:3000";
    process.env.SUPABASE_URL = "https://example.test";
    assert.throws(() => stripeTestConnectionEnabled(), /local test database/);
    process.env.SUPABASE_URL = "http://127.0.0.1:54321";
    process.env.NODE_ENV = "production";
    assert.throws(() => stripeTestConnectionEnabled(), /development mode/);
    assert.throws(() => stripeTestTaxEnabled(), /development mode/);
    assert.throws(() => commerceTestFoundationEnabled(), /development mode/);
  } finally {
    for (const name of names) {
      if (original[name] === undefined) delete process.env[name];
      else process.env[name] = original[name];
    }
  }
});
