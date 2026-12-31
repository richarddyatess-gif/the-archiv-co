"use server";

import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { requireBusinessAdministrator } from "@/lib/auth/admin";
import { parsePounds } from "@/lib/inventory/amount";
import { inventoryManagementEnabled } from "@/lib/inventory/config";
import { getGalleryArtwork } from "@/sanity/content";

export async function saveInventory(form: FormData) {
  const client = await requireBusinessAdministrator();
  if (!inventoryManagementEnabled()) notFound();

  const fields = z.object({
    artworkId: z.string().min(1).max(200),
    price: z.string(),
    quantity: z.string().regex(/^(0|[1-9]\d{0,6})$/),
    revision: z.string().regex(/^(0|[1-9]\d{0,9})$/),
  }).safeParse({
    artworkId: form.get("artworkId"),
    price: form.get("price"),
    quantity: form.get("quantity"),
    revision: form.get("revision"),
  });
  if (!fields.success) redirect("/manage/inventory?notice=invalid");
  const price = parsePounds(fields.data.price);
  const quantity = Number(fields.data.quantity);
  const revision = Number(fields.data.revision);
  if (price === null || quantity > 1000000 || revision > 2147483647) {
    redirect("/manage/inventory?notice=invalid");
  }

  const artwork = (await getGalleryArtwork())?.find((item) => item._id === fields.data.artworkId);
  if (!artwork || !artwork.category || (artwork.category === "original" && quantity > 1)) {
    redirect("/manage/inventory?notice=invalid");
  }
  const { error } = await client.rpc("save_artwork_inventory", {
    p_artwork_id: artwork._id,
    p_category: artwork.category,
    p_price_pence: price,
    p_quantity: quantity,
    p_expected_revision: revision,
  });
  if (error) {
    if (error.code === "40001") redirect("/manage/inventory?notice=conflict");
    console.error("Unable to save artwork inventory:", error.code);
    throw new Error("Unable to save artwork inventory.");
  }
  redirect("/manage/inventory?notice=saved");
}
