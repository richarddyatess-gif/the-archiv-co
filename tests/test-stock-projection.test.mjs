import assert from "node:assert/strict";
import { test } from "node:test";
import { applyTestStock, stockRowMatchesPublication, testStockRowsSchema } from "../src/lib/artwork/test-stock.ts";

const id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const product = {
  artwork_id: id, category: "print", price_pence: 4500, quantity: 6,
  print_editions: [
    { edition: "standard", edition_type: "limited", edition_size: 10, quantity: 4, unframed_price_pence: 4500 },
    { edition: "collector", edition_type: "open", edition_size: null, quantity: 2, unframed_price_pence: 8000 },
  ],
};
const stocks = [
  { artwork_id: id, category: "print", stock_key: "standard", on_hand: 2, held: 2, available: 0, sold_quantity: "2", edition_type: "limited", sale_limit: 10, revision: 3 },
  { artwork_id: id, category: "print", stock_key: "collector", on_hand: 2, held: 0, available: 2, sold_quantity: "0", edition_type: "open", sale_limit: null, revision: 1 },
];

test("local test availability uses held stock and the least available edition price", () => {
  const result = applyTestStock(product, testStockRowsSchema.parse(stocks));
  assert.equal(result.test_stock_status, "ready");
  assert.equal(result.quantity, 2);
  assert.equal(result.price_pence, 8000);
  assert.deepEqual(result.print_editions.map((edition) => edition.quantity), [0, 2]);
  assert.equal(product.print_editions[0].quantity, 4);
});

test("missing or changed stock settings fail closed instead of restoring snapshot quantities", () => {
  for (const rows of [[], [stocks[0]], [{ ...stocks[0], sale_limit: 20 }, stocks[1]]]) {
    const result = applyTestStock(product, rows);
    assert.equal(result.test_stock_status, "needs-setup");
    assert.equal(result.quantity, 0);
    assert.deepEqual(result.print_editions.map((edition) => edition.quantity), [0, 0]);
  }
  assert.equal(testStockRowsSchema.safeParse([stocks[0], stocks[0]]).success, false);
  assert.equal(testStockRowsSchema.safeParse([{ ...stocks[0], available: 1 }]).success, false);
});

test("individual editions can be managed only when their stock settings match the publication", () => {
  assert.equal(stockRowMatchesPublication(product, stocks[0]), true);
  assert.equal(stockRowMatchesPublication(product, { ...stocks[0], edition_type: "open" }), false);
  assert.equal(stockRowMatchesPublication(product, { ...stocks[0], artwork_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" }), false);
});

test("non-print availability excludes holds and rejects incompatible stock", () => {
  const sculpture = { ...product, category: "sculpture", quantity: 5, print_editions: [] };
  const stock = { ...stocks[0], category: "sculpture", stock_key: "product",
    on_hand: 2, held: 1, available: 1, edition_type: null, sale_limit: null };
  assert.equal(applyTestStock(sculpture, [stock]).quantity, 1);
  assert.equal(sculpture.quantity, 5);
  for (const rows of [[], [{ ...stock, category: "figurine" }], [{ ...stock, sale_limit: 1 }]]) {
    const result = applyTestStock(sculpture, rows);
    assert.equal(result.test_stock_status, "needs-setup");
    assert.equal(result.quantity, 0);
  }
  const original = { ...sculpture, category: "original" };
  assert.equal(applyTestStock(original, [{ ...stock, category: "original", sale_limit: 1 }]).test_stock_status, "ready");
  assert.equal(applyTestStock(original, [{ ...stock, category: "original" }]).test_stock_status, "needs-setup");
});
