"use server";

import { z } from "zod";
import { basketEnabled } from "@/lib/artwork/config";
import { basketItemsSchema, basketVariant } from "@/lib/basket";
import { createAuthClient } from "@/lib/auth/server";

async function customerClient(expectedUser: string) {
  if (!basketEnabled()) throw new Error("Basket is not enabled.");
  const client = await createAuthClient(true);
  const { data, error } = await client.auth.getUser();
  if (error || !data.user || data.user.id !== expectedUser) throw new Error("Your session changed. Reload the page before using your basket.");
  return client;
}

async function readBasket(client: Awaited<ReturnType<typeof customerClient>>) {
  const { data, error } = await client.rpc("get_customer_basket");
  if (error) {
    console.error("Unable to load account basket:", error.code);
    throw new Error("Unable to load your account basket. Please try again.");
  }
  return basketItemsSchema.parse(data);
}

export async function loadAccountBasket(userId: string) {
  const id = z.string().uuid().parse(userId);
  return readBasket(await customerClient(id));
}

export async function changeAccountBasket(userId: string, artworkId: string, variant: string, quantity: number, expected: number) {
  const input = z.object({
    userId: z.string().uuid(), artworkId: z.string().uuid(), variant: basketVariant,
    quantity: z.number().int().min(0).max(2000000), expected: z.number().int().min(0).max(2000000),
  }).parse({ userId, artworkId, variant, quantity, expected });
  const client = await customerClient(input.userId);
  const { error } = await client.rpc("set_customer_basket_item", {
    p_artwork_id: input.artworkId, p_variant: input.variant, p_quantity: input.quantity, p_expected_quantity: input.expected,
  });
  if (error) {
    console.error("Unable to update account basket:", error.code);
    if (error.code === "40001") throw new Error("Your basket changed in another tab. Reload and try again.");
    throw new Error("Unable to update your basket. Please try again.");
  }
  return readBasket(client);
}

export async function mergeAccountBasket(userId: string, batchId: string, items: unknown) {
  const id = z.string().uuid().parse(userId);
  const batch = z.string().uuid().parse(batchId);
  const parsed = basketItemsSchema.min(1).parse(items);
  const client = await customerClient(id);
  const { error } = await client.rpc("merge_customer_basket", { p_batch_id: batch, p_items: parsed });
  if (error) {
    console.error("Unable to merge guest basket:", error.code);
    throw new Error("We couldn't merge your guest basket. It is still saved on this device; please try again.");
  }
  return readBasket(client);
}
