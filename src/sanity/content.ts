import { z } from "zod";

const imageSchema = z.object({
  alt: z.string().min(1),
  url: z.string().url().refine((value) => {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "cdn.sanity.io" && url.pathname.startsWith("/images/");
  }, "Expected a Sanity image URL"),
});
const collectionSchema = z.object({
  _id: z.string(),
  title: z.string().min(1),
  description: z.string(),
  image: imageSchema.nullable(),
});
const artworkSchema = z.object({
  _id: z.string(),
  title: z.string().min(1),
  image: imageSchema,
  description: z.string(),
  price: z.string(),
  options: z.string(),
  collection: z.string(),
});
const photographSchema = z.object({
  _id: z.string(),
  title: z.string().min(1),
  image: imageSchema,
  caption: z.string(),
});
const projectSummarySchema = z.object({
  _id: z.string(),
  title: z.string().min(1),
  slug: z.string().min(1).refine((value) => !/[\/?#%]/.test(value) && ![".", ".."].includes(value), "Invalid project page address"),
  image: imageSchema,
  client: z.string(),
  industry: z.string(),
  summary: z.string(),
});
const projectSchema = projectSummarySchema.extend({
  brief: z.string(),
  approach: z.string(),
  images: z.array(imageSchema.extend({ _key: z.string() })),
});

export type PortfolioImage = z.infer<typeof imageSchema>;
export type DesignProjectSummary = z.infer<typeof projectSummarySchema>;

const galleryArtworkSchema = artworkSchema.extend({
  collectionId: z.string(),
  category: z.enum(["", "original", "print"]),
  categoryIds: z.array(z.string()),
  dimensions: z.string(),
  medium: z.string(),
  shipping: z.string(),
  images: z.array(imageSchema.extend({ _key: z.string() })),
  featured: z.boolean(),
  sold: z.boolean(),
  createdAt: z.string(),
});
export type GalleryArtwork = z.infer<typeof galleryArtworkSchema>;
export type GalleryCollection = z.infer<typeof collectionSchema>;
const galleryCategorySchema = z.object({
  _id: z.string(),
  title: z.string().min(1),
  description: z.string(),
});

const imageProjection = `{alt, "url": asset->url}`;
const projectSummaryProjection = `{
  _id, title, "slug": slug.current, "image": image${imageProjection},
  "client": coalesce(client, ""), "industry": coalesce(industry, ""),
  "summary": coalesce(summary, "")
}`;
const projectProjection = `{
  _id, title, "slug": slug.current, "image": image${imageProjection},
  "client": coalesce(client, ""), "industry": coalesce(industry, ""),
  "summary": coalesce(summary, ""), "brief": coalesce(brief, ""),
  "approach": coalesce(approach, ""),
  "images": coalesce(images[]{_key, alt, "url": asset->url}, [])
}`;

async function querySanity<T>(query: string, schema: z.ZodType<T>, params?: Record<string, string>): Promise<T | null> {
  const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID;
  const dataset = process.env.NEXT_PUBLIC_SANITY_DATASET;
  if (!projectId && !dataset) return null;
  if (!projectId || !dataset || !/^[a-z0-9-]+$/.test(projectId) || !/^[a-z0-9_-]+$/.test(dataset)) {
    throw new Error("Sanity project ID or dataset is missing or invalid.");
  }

  const url = new URL(`https://${projectId}.api.sanity.io/v2026-03-01/data/query/${dataset}`);
  url.searchParams.set("query", query);
  url.searchParams.set("perspective", "published");
  for (const [name, value] of Object.entries(params ?? {})) {
    url.searchParams.set(`$${name}`, JSON.stringify(value));
  }
  const response = await fetch(url, { next: { revalidate: 60 } });
  if (!response.ok) {
    throw new Error(`Sanity content request failed (${response.status}). Project: ${projectId}; dataset: ${dataset}.`);
  }
  const body: unknown = await response.json();
  return z.object({ result: schema }).parse(body).result;
}

export function getPrints() {
  return querySanity(`{
    "collections": *[_type == "printCollection"] | order(order asc, _createdAt desc) {
      _id, title, "description": coalesce(description, ""), "image": image${imageProjection}
    },
    "artwork": *[_type == "printArtwork"] | order(order asc, _createdAt desc) {
      _id, title, "image": image${imageProjection}, "description": coalesce(description, ""),
      "price": coalesce(price, ""), "options": coalesce(options, ""),
      "collection": coalesce(collection->title, "")
    }
  }`, z.object({ collections: z.array(collectionSchema), artwork: z.array(artworkSchema) }));
}

export function getGalleryArtwork() {
  return querySanity(`*[_type == "printArtwork"] | order(order asc, _createdAt desc) {
    _id, title, "image": image${imageProjection}, "description": coalesce(description, ""),
    "price": coalesce(price, ""), "options": coalesce(options, ""),
    "collection": coalesce(collection->title, ""), "collectionId": coalesce(collection->_id, ""),
    "category": coalesce(category, ""), "categoryIds": coalesce(additionalCategories[]._ref, []),
    "dimensions": coalesce(dimensions, ""), "medium": coalesce(medium, ""),
    "shipping": coalesce(shipping, ""), "images": coalesce(images[]{_key, alt, "url": asset->url}, []),
    "featured": coalesce(featured, false), "sold": coalesce(sold, false), "createdAt": _createdAt
  }`, z.array(galleryArtworkSchema));
}

export function getGalleryCollections() {
  return querySanity(`*[_type == "printCollection"] | order(order asc, _createdAt desc) {
    _id, title, "description": coalesce(description, ""), "image": image${imageProjection}
  }`, z.array(collectionSchema));
}

export function getGalleryCategories() {
  return querySanity(`*[_type == "artCategory"] | order(order asc, _createdAt desc) {
    _id, title, "description": coalesce(description, "")
  }`, z.array(galleryCategorySchema));
}

export function getPhotographs() {
  return querySanity(`*[_type == "photograph"] | order(order asc, _createdAt desc) {
    _id, title, "image": image${imageProjection}, "caption": coalesce(caption, "")
  }`, z.array(photographSchema));
}

export function getDesignProjects() {
  return querySanity(`*[_type == "designProject"] | order(order asc, _createdAt desc) ${projectSummaryProjection}`, z.array(projectSummarySchema));
}

export function getDesignProject(slug: string) {
  return querySanity(`*[_type == "designProject" && slug.current == $slug][0] ${projectProjection}`, projectSchema.nullable(), { slug });
}
