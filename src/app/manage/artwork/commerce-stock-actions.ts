"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { nativeArtworkDraftsEnabled } from "@/lib/artwork/config";
import { requireBusinessAdministrator } from "@/lib/auth/admin";
import { commerceTestFoundationEnabled } from "@/lib/checkout/stripe-config";

const stockInput = z.object({
  id: z.string().uuid(),
  publicationId: z.string().uuid(),
  stockKey: z.enum(["product", "standard", "collector"]),
  quantity: z.string().regex(/^(0|[1-9]\d{0,6})$/).transform(Number).pipe(z.number().max(1000000)),
  reason: z.string().trim().min(1).max(500).refine((value) => !/[\u0000-\u001f\u007f-\u009f]/.test(value)),
});
const revision = z.string().regex(/^[1-9]\d{0,9}$/).transform(Number).pipe(z.number().max(2147483647));

async function authorizeCommerceStock() {
  const client = await requireBusinessAdministrator();
  if (!nativeArtworkDraftsEnabled() || !commerceTestFoundationEnabled()) notFound();
  return client;
}

function parseStock(form: FormData) {
  return stockInput.safeParse({
    id: form.get("id"), publicationId: form.get("publicationId"), stockKey: form.get("stockKey"),
    quantity: form.get("quantity"), reason: form.get("reason"),
  });
}

export async function initializeCommerceStock(form: FormData) {
  const client = await authorizeCommerceStock();
  const parsed = parseStock(form);
  if (!parsed.success) redirect("/manage/artwork?notice=commerce-stock-invalid");
  const { error } = await client.rpc("initialize_commerce_inventory", {
    p_artwork_id: parsed.data.id, p_publication_id: parsed.data.publicationId,
    p_stock_key: parsed.data.stockKey, p_on_hand: parsed.data.quantity, p_reason: parsed.data.reason,
  });
  if (error) {
    if (error.code === "40001") redirect("/manage/artwork?notice=commerce-stock-conflict");
    if (error.code === "22023") redirect("/manage/artwork?notice=commerce-stock-invalid");
    console.error("Unable to initialize sandbox commerce stock:", error.code);
    throw new Error("Unable to initialize sandbox commerce stock.");
  }
  revalidatePath("/", "layout");
  redirect("/manage/artwork?notice=commerce-stock-started");
}

export async function adjustCommerceStock(form: FormData) {
  const client = await authorizeCommerceStock();
  const parsed = parseStock(form);
  const parsedRevision = revision.safeParse(form.get("revision"));
  if (!parsed.success || !parsedRevision.success) redirect("/manage/artwork?notice=commerce-stock-invalid");
  const { error } = await client.rpc("adjust_commerce_inventory", {
    p_artwork_id: parsed.data.id, p_publication_id: parsed.data.publicationId,
    p_stock_key: parsed.data.stockKey, p_on_hand: parsed.data.quantity,
    p_expected_revision: parsedRevision.data, p_reason: parsed.data.reason,
  });
  if (error) {
    if (error.code === "40001") redirect("/manage/artwork?notice=commerce-stock-conflict");
    if (error.code === "22023") redirect("/manage/artwork?notice=commerce-stock-invalid");
    console.error("Unable to adjust sandbox commerce stock:", error.code);
    throw new Error("Unable to adjust sandbox commerce stock.");
  }
  revalidatePath("/", "layout");
  redirect("/manage/artwork?notice=commerce-stock-saved");
}
