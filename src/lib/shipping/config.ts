import "server-only";

export function shippingManagementEnabled() {
  const value = process.env.SHIPPING_MANAGEMENT_ENABLED;
  if (!value || value === "false") return false;
  if (value === "true") return true;
  throw new Error("SHIPPING_MANAGEMENT_ENABLED must be true or false.");
}
