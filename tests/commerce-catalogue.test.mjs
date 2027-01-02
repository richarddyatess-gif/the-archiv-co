import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

const mock = (source) => ({ url: `data:text/javascript,${encodeURIComponent(source)}`, shortCircuit: true });
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "server-only") return mock("export {}");
    if (specifier === "@supabase/supabase-js") return mock("export function createClient() { return globalThis.commerceCatalogue.database; }");
    if (specifier === "@/lib/auth/config") return mock('export function getAuthConfig() { return { projectUrl: "http://127.0.0.1:54321", publishableKey: "sb_publishable_test" }; }');
    if (specifier === "@/lib/artwork/config") return mock("export function nativeCatalogEnabled() { return true; }");
    if (specifier === "@/lib/checkout/config") return mock("export function testOrdersEnabled() { return globalThis.commerceCatalogue.testOrders; }");
    if (specifier === "@/lib/checkout/stripe-config") return mock("export function commerceTestFoundationEnabled() { return globalThis.commerceCatalogue.foundation; }");
    if (specifier === "@/lib/artwork/test-stock") return nextResolve(new URL("../src/lib/artwork/test-stock.ts", import.meta.url).href, context);
    return nextResolve(specifier, context);
  },
});
const { getNativePublications } = await import("../src/lib/artwork/publication.ts");
const artwork = "b0000000-0000-4000-8000-000000000001";
const publication = "b0000000-0000-4000-8000-000000000002";
const product = {
  artwork_id: artwork, publication_id: publication, title: "Synthetic original", category: "original",
  description: "", medium: "", dimensions: "", price_pence: 4500, quantity: 1, print_editions: [],
  image_names: [`${artwork}/${publication}-1.webp`], published_at: "2027-01-01",
};
const row = { artwork_id: artwork, category: "original", stock_key: "product", on_hand: 1,
  held: 1, available: 0, sold_quantity: "0", edition_type: null, sale_limit: 1, revision: 1 };

test("catalogue selects the gated foundation stock without changing legacy management", async () => {
  const previous = process.env.SUPABASE_SECRET_KEY;
  const calls = [];
  const state = {
    testOrders: true, foundation: true,
    database: { rpc: async (name) => {
      calls.push(name);
      if (name === "list_native_publications") return { data: [product], error: null };
      if (name === "list_commerce_catalogue_stock") return { data: state.stock, error: state.error };
      if (name === "list_experimental_native_stock") return { data: [{ ...row, held: 0, available: 1 }], error: null };
      throw new Error(`Unexpected RPC ${name}`);
    } },
    stock: [row], error: null,
  };
  globalThis.commerceCatalogue = state;
  process.env.SUPABASE_SECRET_KEY = "sb_secret_synthetic";
  try {
    assert.equal((await getNativePublications())[0].quantity, 0);
    assert.equal((await getNativePublications("legacy"))[0].quantity, 1);
    state.stock = [];
    assert.equal((await getNativePublications())[0].test_stock_status, "needs-setup");
    state.error = { code: "synthetic" };
    await assert.rejects(getNativePublications(), /Unable to load sandbox commerce stock/);
    state.foundation = false;
    assert.equal((await getNativePublications())[0].quantity, 1);
    state.testOrders = false;
    const before = calls.length;
    assert.equal((await getNativePublications())[0].quantity, 1);
    assert.deepEqual(calls.slice(before), ["list_native_publications"]);
  } finally {
    if (previous === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = previous;
    delete globalThis.commerceCatalogue;
  }
});
