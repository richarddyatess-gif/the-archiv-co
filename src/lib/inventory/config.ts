import "server-only";

export function inventoryManagementEnabled() {
  const value = process.env.INVENTORY_MANAGEMENT_ENABLED;
  if (!value || value === "false") return false;
  if (value === "true") return true;
  throw new Error("INVENTORY_MANAGEMENT_ENABLED must be true or false.");
}
