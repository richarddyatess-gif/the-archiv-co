import "server-only";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { getAuthConfig } from "@/lib/auth/config";
import { nativeCatalogEnabled } from "@/lib/artwork/config";
import { testOrdersEnabled } from "@/lib/checkout/config";
import { commerceTestFoundationEnabled } from "@/lib/checkout/stripe-config";
import { applyTestStock, testStockRowsSchema } from "@/lib/artwork/test-stock";

export const nativeGalleryBucket = "native-gallery-images-private";

const publicationSchema = z.object({
  artwork_id: z.string().uuid(),
  publication_id: z.string().uuid(),
  title: z.string().min(1).max(200),
  category: z.enum(["original", "print", "sculpture", "figurine", "other"]),
  description: z.string(),
  medium: z.string(),
  dimensions: z.string(),
  price_pence: z.number().int().positive(),
  quantity: z.number().int().min(0),
  print_editions: z.array(z.object({
    edition: z.enum(["standard", "collector"]),
    edition_type: z.enum(["open", "limited"]),
    edition_size: z.number().int().positive().nullable(),
    quantity: z.number().int().min(0),
    unframed_price_pence: z.number().int().positive(),
    framed_price_pence: z.number().int().positive().nullable(),
  })).max(2),
  image_names: z.array(z.string()).min(1).max(2),
  published_at: z.string(),
  test_stock_status: z.enum(["ready", "needs-setup"]).optional(),
}).superRefine((publication, context) => {
  publication.image_names.forEach((name, index) => {
    if (name !== `${publication.artwork_id}/${publication.publication_id}-${index + 1}.webp`) {
      context.addIssue({ code: "custom", message: "Invalid published image path." });
    }
  });
});
export type NativePublication = z.infer<typeof publicationSchema>;

export function createPublicCatalogClient() {
  const config = getAuthConfig();
  if (!config) throw new Error("Native catalogue requires Supabase configuration.");
  return createClient(config.projectUrl, config.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export function createPublishingClient() {
  const config = getAuthConfig();
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!config || !key?.startsWith("sb_secret_")) {
    throw new Error("Native publishing requires a server-only Supabase secret key.");
  }
  return createClient(config.projectUrl, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export async function getNativePublications(stockSource: "catalogue" | "legacy" = "catalogue") {
  if (!nativeCatalogEnabled()) return [];
  const { data, error } = await createPublicCatalogClient().rpc("list_native_publications");
  if (error) {
    console.error("Unable to load native publications:", error.code);
    throw new Error("Unable to load native publications.");
  }
  const publications = z.array(publicationSchema).parse(data);
  if (!testOrdersEnabled()) return publications;
  const stocks = stockSource === "catalogue" && commerceTestFoundationEnabled()
    ? await getCommerceTestStock() : await getLocalTestStock();
  return publications.map((publication) => applyTestStock(publication, stocks));
}

async function getCommerceTestStock() {
  if (!commerceTestFoundationEnabled()) throw new Error("Sandbox commerce stock is unavailable.");
  const { data, error } = await createPublishingClient().rpc("list_commerce_catalogue_stock");
  if (error) {
    console.error("Unable to load sandbox commerce stock:", error.code);
    throw new Error("Unable to load sandbox commerce stock.");
  }
  return testStockRowsSchema.parse(data);
}

export async function getLocalTestStock() {
  if (!testOrdersEnabled()) throw new Error("Local test stock is unavailable.");
  const { data, error } = await createPublishingClient().rpc("list_experimental_native_stock");
  if (error) {
    console.error("Unable to load local test stock:", error.code);
    throw new Error("Unable to load local test stock.");
  }
  return testStockRowsSchema.parse(data);
}
