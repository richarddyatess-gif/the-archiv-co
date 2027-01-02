import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

const mock = (source) => ({ url: `data:text/javascript,${encodeURIComponent(source)}`, shortCircuit: true });
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "server-only") return mock("export {}");
    if (specifier === "stripe") return mock(`
      class StripeError extends Error {}
      export default class Stripe {
        static errors = { StripeError };
        constructor() { globalThis.stripeTest.calls++; }
        balance = { retrieve: async () => {
          if (globalThis.stripeTest.fail) throw new StripeError();
          return { livemode: globalThis.stripeTest.live };
        } };
      }
    `);
    if (specifier === "next/navigation") return mock(`
      export function notFound() { throw new Error("not found"); }
      export function redirect(url) { throw new Error("redirect:" + url); }
    `);
    if (specifier === "@/lib/auth/admin") return mock(`
      export async function requireBusinessAdministrator() {
        if (!globalThis.stripeTest.admin) throw new Error("unauthorized");
      }
    `);
    if (specifier === "@/lib/auth/config") return nextResolve(new URL("../src/lib/auth/config.ts", import.meta.url).href, context);
    if (specifier === "@/lib/artwork/config") return nextResolve(new URL("../src/lib/artwork/config.ts", import.meta.url).href, context);
    if (specifier === "@/lib/checkout/config") return nextResolve(new URL("../src/lib/checkout/config.ts", import.meta.url).href, context);
    if (specifier === "@/lib/checkout/stripe-config") return nextResolve(new URL("../src/lib/checkout/stripe-config.ts", import.meta.url).href, context);
    return nextResolve(specifier, context);
  },
});
const { checkStripeTestConnection } = await import("../src/app/manage/stripe-actions.ts");

test("sandbox connection requires an administrator and reports only test-mode results", async () => {
  const names = ["STRIPE_TEST_CONNECTION_ENABLED", "STRIPE_TEST_SECRET_KEY", "CHECKOUT_TEST_ORDERS_ENABLED",
    "CHECKOUT_PREVIEW_ENABLED", "NODE_ENV", "SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY", "SITE_URL",
    "BASKET_ENABLED", "NATIVE_CATALOG_ENABLED"];
  const original = Object.fromEntries(names.map((name) => [name, process.env[name]]));
  const error = console.error;
  try {
    Object.assign(process.env, {
      STRIPE_TEST_CONNECTION_ENABLED: "true", CHECKOUT_TEST_ORDERS_ENABLED: "true",
      CHECKOUT_PREVIEW_ENABLED: "true", NODE_ENV: "development",
      SUPABASE_URL: "http://127.0.0.1:54321", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_example",
      SITE_URL: "http://127.0.0.1:3000", BASKET_ENABLED: "true", NATIVE_CATALOG_ENABLED: "true",
      STRIPE_TEST_SECRET_KEY: "sk_test_synthetic",
    });
    globalThis.stripeTest = { admin: false, calls: 0, live: false, fail: false };
    await assert.rejects(checkStripeTestConnection(), /unauthorized/);
    assert.equal(globalThis.stripeTest.calls, 0);
    globalThis.stripeTest.admin = true;
    await assert.rejects(checkStripeTestConnection(), /redirect:\/manage\?notice=stripe-connected/);
    globalThis.stripeTest.live = true;
    await assert.rejects(checkStripeTestConnection(), /live-mode balance/);
    globalThis.stripeTest.live = false;
    globalThis.stripeTest.fail = true;
    console.error = () => {};
    await assert.rejects(checkStripeTestConnection(), /redirect:\/manage\?notice=stripe-connection-error/);
    delete process.env.STRIPE_TEST_SECRET_KEY;
    await assert.rejects(checkStripeTestConnection(), /redirect:\/manage\?notice=stripe-key-missing/);
  } finally {
    console.error = error;
    delete globalThis.stripeTest;
    for (const name of names) {
      if (original[name] === undefined) delete process.env[name];
      else process.env[name] = original[name];
    }
  }
});
