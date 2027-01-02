import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

const mock = (source) => ({ url: `data:text/javascript,${encodeURIComponent(source)}`, shortCircuit: true });
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "next/cache") return mock("export function revalidatePath() { globalThis.commerceStockAdmin.revalidated++; }");
    if (specifier === "next/navigation") return mock(`
      export function notFound() { throw new Error("not-found"); }
      export function redirect(url) { throw new Error("redirect:" + url); }
    `);
    if (specifier === "@/lib/auth/admin") return mock(`
      export async function requireBusinessAdministrator() {
        if (!globalThis.commerceStockAdmin.admin) throw new Error("unauthorized");
        return globalThis.commerceStockAdmin.client;
      }
    `);
    if (specifier === "@/lib/artwork/config") return mock("export function nativeArtworkDraftsEnabled() { return globalThis.commerceStockAdmin.drafts; }");
    if (specifier === "@/lib/checkout/stripe-config") return mock("export function commerceTestFoundationEnabled() { return globalThis.commerceStockAdmin.foundation; }");
    return nextResolve(specifier, context);
  },
});
const { initializeCommerceStock, adjustCommerceStock } = await import("../src/app/manage/artwork/commerce-stock-actions.ts");
const artwork = "b0000000-0000-4000-8000-000000000001";
const publication = "b0000000-0000-4000-8000-000000000002";

function form() {
  const data = new FormData();
  for (const [key, value] of Object.entries({
    id: artwork, publicationId: publication, stockKey: "standard",
    quantity: "3", reason: "  Synthetic inventory  ", revision: "4",
  })) data.set(key, value);
  return data;
}

test("commerce stock actions require a local administrator and validate audited adjustments", async () => {
  const calls = [];
  const state = {
    admin: false, drafts: true, foundation: true, revalidated: 0, error: null,
    client: { rpc: async (name, args) => { calls.push({ name, args }); return { error: state.error }; } },
  };
  globalThis.commerceStockAdmin = state;
  try {
    await assert.rejects(initializeCommerceStock(form()), /unauthorized/);
    state.admin = true; state.foundation = false;
    await assert.rejects(initializeCommerceStock(form()), /not-found/);
    assert.equal(calls.length, 0);
    state.foundation = true;
    const invalid = form(); invalid.set("reason", " ");
    await assert.rejects(initializeCommerceStock(invalid), /commerce-stock-invalid/);
    assert.equal(calls.length, 0);
    await assert.rejects(initializeCommerceStock(form()), /commerce-stock-started/);
    assert.equal(calls.at(-1).name, "initialize_commerce_inventory");
    assert.equal(calls.at(-1).args.p_reason, "Synthetic inventory");
    assert.equal(calls.at(-1).args.p_on_hand, 3);
    await assert.rejects(adjustCommerceStock(form()), /commerce-stock-saved/);
    assert.equal(calls.at(-1).args.p_expected_revision, 4);
    assert.equal(state.revalidated, 2);
    state.error = { code: "40001" };
    await assert.rejects(adjustCommerceStock(form()), /commerce-stock-conflict/);
    state.error = { code: "22023" };
    await assert.rejects(adjustCommerceStock(form()), /commerce-stock-invalid/);
    assert.equal(state.revalidated, 2);
  } finally { delete globalThis.commerceStockAdmin; }
});
