"use server";

import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { requireBusinessAdministrator } from "@/lib/auth/admin";
import { parsePounds } from "@/lib/money";
import { shippingManagementEnabled } from "@/lib/shipping/config";

export async function saveShippingRate(form: FormData) {
  const client = await requireBusinessAdministrator();
  if (!shippingManagementEnabled()) notFound();

  const fields = z.object({
    id: z.union([z.literal(""), z.string().uuid()]),
    region: z.enum(["uk", "international"]),
    name: z.string().trim().min(2).max(80).refine((value) => !/[\u0000-\u001f\u007f]/.test(value)),
    price: z.string(),
    revision: z.string().regex(/^(0|[1-9]\d{0,9})$/),
    enabled: z.union([z.literal("on"), z.null()]),
  }).safeParse({
    id: form.get("id"),
    region: form.get("region"),
    name: form.get("name"),
    price: form.get("price"),
    revision: form.get("revision"),
    enabled: form.get("enabled"),
  });
  if (!fields.success) redirect("/manage/shipping?notice=invalid");
  const price = parsePounds(fields.data.price, { allowZero: true });
  const revision = Number(fields.data.revision);
  if (price === null || revision > 2147483647 ||
      (!fields.data.id && revision !== 0) || (fields.data.id && revision === 0)) {
    redirect("/manage/shipping?notice=invalid");
  }
  const { error } = await client.rpc("save_shipping_rate", {
    p_id: fields.data.id || null,
    p_region: fields.data.region,
    p_name: fields.data.name,
    p_price_pence: price,
    p_enabled: fields.data.enabled === "on",
    p_expected_revision: revision,
  });
  if (error) {
    if (error.code === "40001") redirect("/manage/shipping?notice=conflict");
    if (error.code === "23505") redirect("/manage/shipping?notice=duplicate");
    console.error("Unable to save shipping rate:", error.code);
    throw new Error("Unable to save shipping rate.");
  }
  redirect("/manage/shipping?notice=saved");
}
