import assert from "node:assert/strict";
import { after, test } from "node:test";
import { getDesignProject, getDesignProjects, getGalleryArtwork, getGalleryCategories, getGalleryCollections, getPhotographs, getPrints } from "../src/sanity/content.ts";

const originalFetch = globalThis.fetch;
const originalProject = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID;
const originalDataset = process.env.NEXT_PUBLIC_SANITY_DATASET;
const image = { alt: "Test image", url: "https://cdn.sanity.io/images/demo/production/test.jpg" };

after(() => {
  globalThis.fetch = originalFetch;
  for (const [key, value] of [
    ["NEXT_PUBLIC_SANITY_PROJECT_ID", originalProject],
    ["NEXT_PUBLIC_SANITY_DATASET", originalDataset],
  ]) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

test("unconfigured studio preserves the empty state, but partial configuration fails", async () => {
  delete process.env.NEXT_PUBLIC_SANITY_PROJECT_ID;
  delete process.env.NEXT_PUBLIC_SANITY_DATASET;
  assert.equal(await getPrints(), null);
  process.env.NEXT_PUBLIC_SANITY_PROJECT_ID = "demo";
  await assert.rejects(getPrints(), /missing or invalid/);
});

test("queries published content and passes project slugs as parameters", async () => {
  process.env.NEXT_PUBLIC_SANITY_PROJECT_ID = "demo";
  process.env.NEXT_PUBLIC_SANITY_DATASET = "production";
  const project = { _id: "p1", title: "Test", slug: "test", image, client: "", industry: "", summary: "", brief: "", approach: "", images: [] };
  const requests = [];
  globalThis.fetch = async (input) => {
    const url = new URL(input);
    requests.push(url);
    const query = url.searchParams.get("query");
    const result = query.includes("printCollection") ? { collections: [], artwork: [] }
      : query.includes("photograph") ? [{ _id: "a", title: "Photo", image, caption: "" }]
        : query.includes("$slug") ? project : [project];
    return new Response(JSON.stringify({ result }), { status: 200 });
  };
  assert.deepEqual(await getPrints(), { collections: [], artwork: [] });
  assert.equal((await getPhotographs())[0].title, "Photo");
  assert.equal((await getDesignProjects())[0].title, "Test");
  assert.equal((await getDesignProject("test")).title, "Test");
  assert.equal(requests.at(-1).searchParams.get("$slug"), '"test"');
  assert.ok(requests.every((url) => url.searchParams.get("perspective") === "published"));
});

test("failed requests and images from other hosts are rejected", async () => {
  globalThis.fetch = async () => new Response("", { status: 503 });
  await assert.rejects(getPhotographs(), /failed \(503\).*Project: demo; dataset: production/);
  globalThis.fetch = async () => new Response(JSON.stringify({
    result: [{ _id: "a", title: "Photo", image: { alt: "Bad", url: "https://example.com/image.jpg" }, caption: "" }],
  }), { status: 200 });
  await assert.rejects(getPhotographs());
});

test("gallery accepts existing uncategorised work and explicit sold originals", async () => {
  const base = {
    image, description: "", price: "", options: "", collection: "", collectionId: "", categoryIds: [],
    dimensions: "", medium: "", shipping: "", images: [], featured: false,
    createdAt: "2026-01-01T00:00:00Z",
  };
  let requested;
  globalThis.fetch = async (input) => {
    requested = new URL(input);
    return new Response(JSON.stringify({
      result: [
        { ...base, _id: "legacy", title: "Existing artwork", category: "", sold: false, images: [
          { ...image, _key: "first", url: "https://cdn.sanity.io/images/demo/production/first.jpg" },
          { ...image, _key: "second", url: "https://cdn.sanity.io/images/demo/production/second.jpg" },
        ] },
        { ...base, _id: "sold", title: "Sold work", category: "original", sold: true },
      ],
    }), { status: 200 });
  };
  const artworks = await getGalleryArtwork();
  assert.equal(artworks[0].category, "");
  assert.equal(artworks[1].sold, true);
  assert.deepEqual(artworks[0].images.map((item) => item._key), ["first", "second"]);
  assert.equal(requested.searchParams.get("perspective"), "published");
  assert.match(requested.searchParams.get("query"), /coalesce\(sold, false\)/);
  assert.match(requested.searchParams.get("query"), /coalesce\(additionalCategories\[\]._ref, \[\]\)/);
  assert.match(requested.searchParams.get("query"), /coalesce\(images\[\]/);
});

test("gallery fetches published collections including those without cover images", async () => {
  let requested;
  globalThis.fetch = async (input) => {
    requested = new URL(input);
    return new Response(JSON.stringify({
      result: [{ _id: "collection", title: "Test collection", description: "", image: null }],
    }), { status: 200 });
  };
  assert.equal((await getGalleryCollections())[0].image, null);
  assert.equal(requested.searchParams.get("perspective"), "published");
});

test("additional categories are fetched from published content", async () => {
  let requested;
  globalThis.fetch = async (input) => {
    requested = new URL(input);
    return new Response(JSON.stringify({
      result: [{ _id: "photographic", title: "Photography", description: "" }],
    }), { status: 200 });
  };
  assert.equal((await getGalleryCategories())[0].title, "Photography");
  assert.equal(requested.searchParams.get("perspective"), "published");
  assert.match(requested.searchParams.get("query"), /artCategory/);
});
