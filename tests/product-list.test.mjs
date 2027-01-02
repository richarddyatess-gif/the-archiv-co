import assert from "node:assert/strict";
import { test } from "node:test";
import { filterAndSortProducts } from "../src/lib/artwork/product-list.ts";

const products = [
  { title: "Zebra", category: "print", categoryLabel: "Print" },
  { title: "apple", category: "sculpture", categoryLabel: "Sculpture" },
  { title: "Art 10", category: "print", categoryLabel: "Print" },
  { title: "Art 2", category: "print", categoryLabel: "Print" },
];

test("product search and type filters work together without changing source order", () => {
  assert.deepEqual(filterAndSortProducts(products, " ART ", "print", "recent").map((p) => p.title), ["Art 10", "Art 2"]);
  assert.deepEqual(filterAndSortProducts(products, "art", "sculpture", "recent"), []);
  assert.equal(products[0].title, "Zebra");
});

test("products sort by name or type and then name", () => {
  assert.deepEqual(filterAndSortProducts(products, "", "all", "a-z").map((p) => p.title), ["apple", "Art 2", "Art 10", "Zebra"]);
  assert.deepEqual(filterAndSortProducts(products, "", "all", "z-a").map((p) => p.title), ["Zebra", "Art 10", "Art 2", "apple"]);
  assert.deepEqual(filterAndSortProducts(products, "", "all", "category").map((p) => p.title), ["Art 2", "Art 10", "Zebra", "apple"]);
});
