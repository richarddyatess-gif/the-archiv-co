import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@/lib/basket") return nextResolve(new URL("../src/lib/basket.ts", import.meta.url).href, context);
    return nextResolve(specifier, context);
  },
});
const { previewQuote, quoteInputSchema, reviewedQuoteSchema } = await import("../src/lib/checkout/quote.ts");
const id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const shippingId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const products = [{
  artwork_id: id, title: "Test print", category: "print",
  print_editions: [{
    edition: "standard", edition_type: "open", edition_size: null, quantity: 3,
    unframed_price_pence: 4500, framed_price_pence: 6500,
  }],
}];
const rates = [{ id: shippingId, region: "uk", name: "Standard", price_pence: 500 }];
const items = [
  { artwork_id: id, variant: "standard-unframed", quantity: 2 },
  { artwork_id: id, variant: "standard-framed", quantity: 1 },
];

test("review uses published variant prices and the configured delivery price", () => {
  const parsed = quoteInputSchema.parse({ items: items.map((item) => ({ ...item, price: 1 })), region: "uk", shippingId });
  const result = previewQuote(parsed, products, rates);
  assert.equal(result.subtotal, "15500");
  assert.equal(result.total, "16000");
  assert.deepEqual(result.lines.map((line) => line.unitPrice), [4500, 6500]);
  assert.deepEqual(result.lines.map((line) => [line.artworkId, line.variant]), items.map((item) => [item.artwork_id, item.variant]));
  const reviewed = reviewedQuoteSchema.parse({
    lines: result.lines, shippingName: result.shipping.name, shippingPrice: result.shipping.price,
    subtotal: result.subtotal, total: result.total,
  });
  assert.equal("option" in reviewed.lines[0], false);
  assert.equal(reviewedQuoteSchema.safeParse({ ...reviewed, lines: [] }).success, false);
});

test("large test totals use exact integer arithmetic", () => {
  const manyProducts = Array.from({ length: 10 }, (_, index) => ({
    artwork_id: `${String(index).padStart(8, "0")}-aaaa-4aaa-8aaa-aaaaaaaaaaaa`,
    title: `Product ${index}`, category: "other", price_pence: 999999999, quantity: 2000000,
  }));
  const manyItems = manyProducts.map((product) => ({ artwork_id: product.artwork_id, variant: "product", quantity: 2000000 }));
  const result = previewQuote({ items: manyItems, region: "uk", shippingId }, manyProducts, rates);
  assert.equal(result.total, "19999999980000500");
});

test("review rejects missing options, wrong shipping regions and shared stock shortages", () => {
  assert.ok(previewQuote({ items, region: "international", shippingId }, products, rates).error);
  assert.ok(previewQuote({ items, region: "uk", shippingId }, [], rates).error);
  assert.ok(previewQuote({ items: [...items.slice(0, 1), { ...items[1], quantity: 2 }], region: "uk", shippingId }, products, rates).error);
  assert.equal(quoteInputSchema.safeParse({ items: [], region: "uk", shippingId }).success, false);
});
