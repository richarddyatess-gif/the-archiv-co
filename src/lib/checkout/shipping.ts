import "server-only";
import { z } from "zod";
import { createPublicCatalogClient } from "@/lib/artwork/publication";
import { shippingOptionSchema } from "./quote";

export async function getPublicShippingOptions() {
  const { data, error } = await createPublicCatalogClient().rpc("list_public_shipping_options");
  if (error) {
    console.error("Unable to load public shipping options:", error.code);
    throw new Error("Unable to load delivery options.");
  }
  return z.array(shippingOptionSchema).parse(data);
}
