import assert from "node:assert/strict";
import { test } from "node:test";
import { formatPounds, parsePounds } from "../src/lib/money.ts";

test("prices use exact integer pence", () => {
  for (const [input, expected] of [["0.01", 1], ["45", 4500], ["45.6", 4560], ["9999999.99", 999999999]]) {
    assert.equal(parsePounds(input), expected);
    assert.equal(parsePounds(formatPounds(expected)), expected);
  }
});

test("invalid or unsupported prices are rejected", () => {
  for (const input of ["", "0", "0.00", "-1", "01", ".5", "1.001", "1e2", "10000000", "£1", " 1"]) {
    assert.equal(parsePounds(input), null);
  }
});

test("free shipping is allowed only when explicitly requested", () => {
  assert.equal(parsePounds("0", { allowZero: true }), 0);
  assert.equal(parsePounds("0.00", { allowZero: true }), 0);
  assert.equal(parsePounds("0.001", { allowZero: true }), null);
});
