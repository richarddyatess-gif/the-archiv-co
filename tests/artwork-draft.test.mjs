import assert from "node:assert/strict";
import { test } from "node:test";
import { artworkDraftFields, artworkDraftIdentity } from "../src/lib/artwork/draft.ts";

const draft = {
  id: "", title: "  New artwork  ", category: "print", description: "",
  medium: "", dimensions: "", revision: "0",
};

test("artwork drafts require a title and a supported category", () => {
  assert.equal(artworkDraftFields.parse(draft).title, "New artwork");
  assert.equal(artworkDraftFields.safeParse({ ...draft, title: "  " }).success, false);
  assert.equal(artworkDraftFields.safeParse({ ...draft, title: "bad\ntitle" }).success, false);
  for (const category of ["sculpture", "figurine", "other"]) {
    assert.equal(artworkDraftFields.safeParse({ ...draft, category }).success, true);
  }
  assert.equal(artworkDraftFields.safeParse({ ...draft, category: "unsupported" }).success, false);
  assert.equal(artworkDraftFields.safeParse({ ...draft, description: "x".repeat(10001) }).success, false);
});

test("draft creation and editing require matching revision states", () => {
  const id = "11111111-1111-4111-8111-111111111111";
  assert.equal(artworkDraftFields.safeParse({ ...draft, id, revision: "1" }).success, true);
  assert.equal(artworkDraftFields.safeParse({ ...draft, id, revision: "0" }).success, false);
  assert.equal(artworkDraftFields.safeParse({ ...draft, revision: "1" }).success, false);
  assert.equal(artworkDraftFields.safeParse({ ...draft, id, revision: "2147483648" }).success, false);
});

test("duplicating saved details requires a valid draft and current revision", () => {
  const id = "11111111-1111-4111-8111-111111111111";
  assert.equal(artworkDraftIdentity.safeParse({ id, revision: "1" }).success, true);
  for (const revision of ["0", "-1", "2147483648", "01"]) {
    assert.equal(artworkDraftIdentity.safeParse({ id, revision }).success, false);
  }
  assert.equal(artworkDraftIdentity.safeParse({ id: "", revision: "1" }).success, false);
});
