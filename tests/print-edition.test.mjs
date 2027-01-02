import assert from "node:assert/strict";
import { test } from "node:test";
import { parsePrintEdition } from "../src/lib/artwork/edition.ts";

const fields = {
  artworkId: "11111111-1111-4111-8111-111111111111",
  edition: "standard",
  editionType: "open",
  editionSize: "",
  quantity: "5",
  unframedPrice: "45.00",
  framedPrice: "",
  revision: "0",
};

function parse(overrides) {
  const form = new FormData();
  for (const [key, value] of Object.entries({ ...fields, ...overrides })) form.set(key, value);
  return parsePrintEdition(form);
}

test("open and limited editions use one shared quantity", () => {
  assert.equal(parse({}).editionSize, null);
  assert.equal(parse({ edition: "collector", editionType: "limited", editionSize: "10", quantity: "10" }).quantity, 10);
  assert.equal(parse({ editionType: "limited", editionSize: "10", quantity: "11" }), null);
  assert.equal(parse({ editionType: "limited", editionSize: "" }), null);
  assert.equal(parse({ editionType: "open", editionSize: "10" }), null);
});

test("invalid edition types, quantities and revisions are rejected", () => {
  assert.equal(parse({ edition: "other" }), null);
  assert.equal(parse({ quantity: "-1" }), null);
  assert.equal(parse({ quantity: "1000001" }), null);
  assert.equal(parse({ revision: "2147483648" }), null);
});
