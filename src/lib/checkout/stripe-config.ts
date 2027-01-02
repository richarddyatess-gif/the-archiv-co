import "server-only";
import { getAuthConfig } from "@/lib/auth/config";
import { testOrdersEnabled } from "@/lib/checkout/config";

export function stripeTestConnectionEnabled() {
  const flag = process.env.STRIPE_TEST_CONNECTION_ENABLED;
  if (!flag || flag === "false") return false;
  if (flag !== "true") throw new Error("STRIPE_TEST_CONNECTION_ENABLED must be true or false.");
  const config = getAuthConfig();
  if (!testOrdersEnabled() || !config || !["localhost", "127.0.0.1"].includes(new URL(config.siteUrl).hostname)) {
    throw new Error("Stripe test connection requires the local simulated checkout and local site.");
  }
  return true;
}

export function getStripeTestSecretKey() {
  if (!stripeTestConnectionEnabled()) throw new Error("Stripe test connection is unavailable.");
  const key = process.env.STRIPE_TEST_SECRET_KEY;
  if (!key) return null;
  if (!/^(sk|rk)_test_[a-zA-Z0-9]+$/.test(key)) {
    throw new Error("Stripe test connection requires a test-mode secret or restricted key.");
  }
  return key;
}

export function stripeTestCheckoutEnabled() {
  const flag = process.env.STRIPE_TEST_CHECKOUT_ENABLED;
  if (!flag || flag === "false") return false;
  if (flag !== "true") throw new Error("STRIPE_TEST_CHECKOUT_ENABLED must be true or false.");
  if (!stripeTestConnectionEnabled() || !getStripeTestSecretKey()) {
    throw new Error("Stripe test checkout requires the local sandbox connection and a test key.");
  }
  if (!/^whsec_[a-zA-Z0-9]+$/.test(process.env.STRIPE_TEST_WEBHOOK_SECRET ?? "")) {
    throw new Error("Stripe test checkout requires a local test webhook signing secret.");
  }
  return true;
}

export function commerceTestFoundationEnabled() {
  const flag = process.env.COMMERCE_TEST_FOUNDATION_ENABLED;
  if (!flag || flag === "false") return false;
  if (flag !== "true") throw new Error("COMMERCE_TEST_FOUNDATION_ENABLED must be true or false.");
  if (!stripeTestCheckoutEnabled()) throw new Error("Commerce test foundation requires local Stripe sandbox checkout.");
  if (!/^whsec_[a-zA-Z0-9]+$/.test(process.env.COMMERCE_TEST_WEBHOOK_SECRET ?? "")) {
    throw new Error("Commerce test foundation requires its own local webhook signing secret.");
  }
  return true;
}

export function getCommerceTestWebhookSecret() {
  if (!commerceTestFoundationEnabled()) throw new Error("Commerce test foundation is unavailable.");
  const secret = process.env.COMMERCE_TEST_WEBHOOK_SECRET;
  if (!secret) throw new Error("Commerce test webhook secret is missing.");
  return secret;
}

export function getStripeTestWebhookSecret() {
  if (!stripeTestCheckoutEnabled()) throw new Error("Stripe test checkout is unavailable.");
  const secret = process.env.STRIPE_TEST_WEBHOOK_SECRET;
  if (!secret) throw new Error("Stripe test webhook secret is missing.");
  return secret;
}

export function stripeTestTaxEnabled() {
  const flag = process.env.STRIPE_TEST_TAX_ENABLED;
  if (!flag || flag === "false") return false;
  if (flag !== "true") throw new Error("STRIPE_TEST_TAX_ENABLED must be true or false.");
  if (!stripeTestCheckoutEnabled()) throw new Error("Stripe test tax requires the local sandbox checkout.");
  return true;
}

export function stripeTestAutoTaxCheckoutEnabled() {
  const flag = process.env.STRIPE_TEST_AUTO_TAX_CHECKOUT_ENABLED;
  if (!flag || flag === "false") return false;
  if (flag !== "true") throw new Error("STRIPE_TEST_AUTO_TAX_CHECKOUT_ENABLED must be true or false.");
  if (!stripeTestTaxEnabled()) throw new Error("Automatic test tax requires the local Stripe Tax sandbox.");
  if (!/^txcd_[0-9]{8}$/.test(process.env.STRIPE_TEST_AUTO_TAX_PRODUCT_CODE ?? "") ||
    !/^txcd_[0-9]{8}$/.test(process.env.STRIPE_TEST_AUTO_TAX_SHIPPING_CODE ?? "")) {
    throw new Error("Automatic test tax requires explicit sandbox product and shipping tax codes.");
  }
  return true;
}

export function getStripeTestAutoTaxCodes() {
  if (!stripeTestAutoTaxCheckoutEnabled()) throw new Error("Automatic test tax is unavailable.");
  const product = process.env.STRIPE_TEST_AUTO_TAX_PRODUCT_CODE;
  const shipping = process.env.STRIPE_TEST_AUTO_TAX_SHIPPING_CODE;
  if (!product || !shipping) throw new Error("Automatic test tax codes are missing.");
  return { product, shipping };
}
