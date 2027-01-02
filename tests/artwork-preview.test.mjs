import assert from "node:assert/strict";
import { test } from "node:test";
import { artworkPreviewName, makeArtworkPreview } from "../src/lib/artwork/preview.ts";

test("preview names are restricted to the original image identifier", () => {
  const id = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  assert.equal(artworkPreviewName(`${id}-my_art.png`), `${id}.jpg`);
  assert.equal(artworkPreviewName(`${id}-../image.png`), null);
  assert.equal(artworkPreviewName("unexpected.jpg"), null);
});

test("previews are bounded, encoded as JPEG and release decoded images", async () => {
  const originalBitmap = globalThis.createImageBitmap;
  const originalDocument = globalThis.document;
  let closed = false;
  let drawn = false;
  const canvas = {
    width: 0, height: 0,
    getContext: () => ({ fillRect() {}, drawImage() { drawn = true; } }),
    toBlob: (callback, type) => callback(new Blob(["preview"], { type })),
  };
  globalThis.createImageBitmap = async () => ({ width: 1200, height: 600, close() { closed = true; } });
  globalThis.document = { createElement: () => canvas };
  try {
    assert.equal((await makeArtworkPreview(new Blob())).type, "image/jpeg");
    assert.equal(canvas.width, 600);
    assert.equal(canvas.height, 300);
    assert.equal(drawn, true);
    assert.equal(closed, true);
    closed = false;
    globalThis.createImageBitmap = async () => ({ width: 10000, height: 5000, close() { closed = true; } });
    await assert.rejects(makeArtworkPreview(new Blob()), /dimensions/);
    assert.equal(closed, true);
  } finally {
    if (originalBitmap === undefined) delete globalThis.createImageBitmap;
    else globalThis.createImageBitmap = originalBitmap;
    if (originalDocument === undefined) delete globalThis.document;
    else globalThis.document = originalDocument;
  }
});
