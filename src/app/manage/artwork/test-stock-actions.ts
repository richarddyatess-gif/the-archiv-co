"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { requireBusinessAdministrator } from "@/lib/auth/admin";
import { nativeArtworkDraftsEnabled } from "@/lib/artwork/config";
import { createPublishingClient } from "@/lib/artwork/publication";
import { testOrdersEnabled } from "@/lib/checkout/config";

const identitySchema = z.object({ id: z.string().uuid(), publicationId: z.string().uuid() });
const quantitySchema = z.string().regex(/^(0|[1-9]\d{0,6})$/).transform(Number).pipe(z.number().max(1000000));
const revisionSchema = z.string().regex(/^[1-9]\d{0,9}$/).transform(Number).pipe(z.number().max(2147483647));

async function authorizeTestStock() {
  await requireBusinessAdministrator();
  if (!nativeArtworkDraftsEnabled() || !testOrdersEnabled()) notFound();
}

export async function initializeTestStock(form: FormData) {
  await authorizeTestStock();
  const parsed = identitySchema.safeParse({ id: form.get("id"), publicationId: form.get("publicationId") });
  if (!parsed.success) redirect("/manage/artwork?notice=test-stock-invalid");
  const { error } = await createPublishingClient().rpc("initialize_experimental_published_stock", {
    p_artwork_id: parsed.data.id, p_publication_id: parsed.data.publicationId,
  });
  if (error) {
    if (error.code === "40001") redirect("/manage/artwork?notice=test-stock-conflict");
    if (error.code === "22023") redirect("/manage/artwork?notice=test-stock-invalid");
    console.error("Unable to initialize local test stock:", error.code);
    throw new Error("Unable to initialize local test stock.");
  }
  revalidatePath("/", "layout");
  redirect("/manage/artwork?notice=test-stock-started");
}

export async function adjustTestStock(form: FormData) {
  await authorizeTestStock();
  const parsed = identitySchema.extend({
    stockKey: z.enum(["product", "standard", "collector"]),
    quantity: quantitySchema,
    revision: revisionSchema,
  }).safeParse({
    id: form.get("id"), publicationId: form.get("publicationId"),
    stockKey: form.get("stockKey"), quantity: form.get("quantity"), revision: form.get("revision"),
  });
  if (!parsed.success) redirect("/manage/artwork?notice=test-stock-invalid");
  const { error } = await createPublishingClient().rpc("adjust_experimental_published_stock", {
    p_artwork_id: parsed.data.id, p_publication_id: parsed.data.publicationId,
    p_stock_key: parsed.data.stockKey, p_on_hand: parsed.data.quantity, p_expected_revision: parsed.data.revision,
  });
  if (error) {
    if (error.code === "40001") redirect("/manage/artwork?notice=test-stock-conflict");
    if (error.code === "22023") redirect("/manage/artwork?notice=test-stock-invalid");
    console.error("Unable to adjust local test stock:", error.code);
    throw new Error("Unable to adjust local test stock.");
  }
  revalidatePath("/", "layout");
  redirect("/manage/artwork?notice=test-stock-saved");
}
