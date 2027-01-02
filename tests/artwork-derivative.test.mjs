import assert from "node:assert/strict";
import { test } from "node:test";
import sharp from "sharp";
import { makePublicDerivative } from "../src/lib/artwork/derivative.ts";

test("public images are resized and re-encoded without original metadata", async () => {
  const original = await sharp({ create: { width: 2000, height: 1000, channels: 3, background: "red" } })
    .jpeg().withMetadata().toBuffer();
  const image = await makePublicDerivative(original);
  const metadata = await sharp(image).metadata();
  assert.equal(metadata.format, "webp");
  assert.equal(metadata.width, 1600);
  assert.equal(metadata.height, 800);
  assert.equal(metadata.exif, undefined);
  assert.equal(metadata.icc, undefined);
});

test("public images reject unsupported or malformed content", async () => {
  await assert.rejects(makePublicDerivative(Buffer.from("<svg></svg>")), /Unsupported/);
  await assert.rejects(makePublicDerivative(Buffer.from([0xff, 0xd8, 0xff, 0x00])));
});
