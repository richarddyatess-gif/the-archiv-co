import "server-only";
import { basketEnabled } from "@/lib/artwork/config";
import { getAuthConfig } from "@/lib/auth/config";

export function checkoutPreviewEnabled() {
  const flag = process.env.CHECKOUT_PREVIEW_ENABLED;
  if (!flag || flag === "false") return false;
  if (flag !== "true") throw new Error("CHECKOUT_PREVIEW_ENABLED must be true or false.");
  const config = getAuthConfig();
  if (process.env.NODE_ENV !== "development" || !config ||
    !["127.0.0.1", "localhost"].includes(new URL(config.projectUrl).hostname) || !basketEnabled()) {
    throw new Error("Checkout preview requires development mode, the local test database and the native basket.");
  }
  return true;
}

export function testOrdersEnabled() {
  const flag = process.env.CHECKOUT_TEST_ORDERS_ENABLED;
  if (!flag || flag === "false") return false;
  if (flag !== "true") throw new Error("CHECKOUT_TEST_ORDERS_ENABLED must be true or false.");
  if (!checkoutPreviewEnabled()) throw new Error("Test orders require the local checkout preview.");
  return true;
}
