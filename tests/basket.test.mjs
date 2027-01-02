import assert from "node:assert/strict";
import { test } from "node:test";
import { basketItemsSchema, basketOption, basketVariantLabel, stockInBasket } from "../src/lib/basket.ts";

const print = {
  artwork_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  category: "print",
  print_editions: [{
    edition: "standard", edition_type: "limited", edition_size: 20, quantity: 3,
    unframed_price_pence: 4500, framed_price_pence: 7000,
  }],
};

test("print options have separate prices and share edition stock", () => {
  assert.equal(basketOption(print, "standard-framed").price, 7000);
  assert.equal(basketVariantLabel("standard-framed"), "Standard / Framed");
  assert.equal(basketVariantLabel("product"), "");
  assert.equal(basketOption(print, "collector-framed"), null);
  assert.equal(stockInBasket([
    { artwork_id: print.artwork_id, variant: "standard-framed", quantity: 2 },
    { artwork_id: print.artwork_id, variant: "standard-unframed", quantity: 1 },
  ], print, "standard-framed"), 3);
});

test("basket storage rejects invalid and duplicate item references", () => {
  const item = { artwork_id: print.artwork_id, variant: "standard-framed", quantity: 1 };
  assert.equal(basketItemsSchema.safeParse([item]).success, true);
  assert.equal(basketItemsSchema.safeParse([item, item]).success, false);
  assert.equal(basketItemsSchema.safeParse([{ ...item, quantity: 0 }]).success, false);
  assert.equal(basketItemsSchema.safeParse([{ ...item, variant: "unknown" }]).success, false);
});
