import assert from "node:assert/strict";
import { test } from "node:test";
import { parseProductDetails } from "../src/lib/artwork/product.ts";

const fields = {
  artworkId: "11111111-1111-4111-8111-111111111111",
  price: "45.00",
  quantity: "5",
  revision: "0",
};

function parse(overrides) {
  const form = new FormData();
  for (const [key, value] of Object.entries({ ...fields, ...overrides })) form.set(key, value);
  return parseProductDetails(form);
}

test("product details require a valid product, quantity and revision", () => {
  assert.equal(parse({}).quantity, 5);
  assert.equal(parse({ quantity: "0" }).quantity, 0);
  for (const quantity of ["-1", "1.5", "01", "1000001"]) assert.equal(parse({ quantity }), null);
  assert.equal(parse({ artworkId: "invalid" }), null);
  assert.equal(parse({ revision: "2147483648" }), null);
});
