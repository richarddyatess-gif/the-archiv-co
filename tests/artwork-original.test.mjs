import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { test } from "node:test";
import { artworkOriginalName, maxArtworkOriginalBytes, uploadArtworkOriginal, validateArtworkOriginal } from "../src/lib/artwork/original.ts";

test("original uploads accept only JPEG or PNG with matching signatures within the limit", () => {
  const jpeg = Uint8Array.of(0xff, 0xd8, 0xff);
  const png = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
  assert.equal(maxArtworkOriginalBytes, 50_000_000);
  assert.equal(validateArtworkOriginal({ type: "image/jpeg", size: 50_000_000 }, jpeg), true);
  assert.equal(validateArtworkOriginal({ type: "image/png", size: 8 }, png), true);
  assert.equal(validateArtworkOriginal({ type: "image/png", size: 8 }, jpeg), false);
  assert.equal(validateArtworkOriginal({ type: "image/webp", size: 8 }, png), false);
  assert.equal(validateArtworkOriginal({ type: "image/jpeg", size: 50_000_001 }, jpeg), false);
  assert.equal(validateArtworkOriginal({ type: "image/jpeg", size: 0 }, jpeg), false);
});

test("original names cannot create extra storage paths", () => {
  assert.equal(artworkOriginalName("../my picture.jpg"), ".._my_picture.jpg");
  assert.equal(artworkOriginalName("x".repeat(101)).length, 100);
});

test("large originals use authenticated chunked uploads", async () => {
  const requests = [];
  let offset = 0;
  const server = createServer(async (request, response) => {
    let length = 0;
    for await (const chunk of request) length += chunk.length;
    requests.push({ method: request.method, headers: request.headers, length });
    offset += length;
    response.setHeader("Tus-Resumable", "1.0.0");
    response.setHeader("Upload-Offset", String(offset));
    if (request.method === "POST") {
      response.writeHead(201, { Location: "/upload/one" });
    } else {
      response.writeHead(204);
    }
    response.end();
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  try {
    const file = Buffer.alloc(6 * 1024 * 1024 + 1);
    file.type = "image/jpeg";
    await uploadArtworkOriginal({
      file, projectUrl: `http://127.0.0.1:${address.port}`, publishableKey: "test-key",
      accessToken: "test-token", objectName: "draft/file", onProgress: () => {},
    });
    assert.deepEqual(requests.map((request) => request.method), ["POST", "PATCH"]);
    assert.equal(requests[0].length, 6 * 1024 * 1024);
    assert.equal(requests[1].length, 1);
    assert.equal(requests[0].headers.authorization, "Bearer test-token");
    assert.equal(requests[0].headers.apikey, "test-key");
    assert.match(requests[0].headers["upload-metadata"], /bucketName YXJ0d29yay1vcmlnaW5hbHMtcHJpdmF0ZQ==/);
  } finally {
    server.close();
    await once(server, "close");
  }
});
