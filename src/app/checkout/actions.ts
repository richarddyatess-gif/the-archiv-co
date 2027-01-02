"use server";

import { checkoutPreviewEnabled } from "@/lib/checkout/config";
import { previewQuote, quoteInputSchema } from "@/lib/checkout/quote";
import { getPublicShippingOptions } from "@/lib/checkout/shipping";
import { getNativePublications } from "@/lib/artwork/publication";

export async function reviewCheckout(input: unknown) {
  if (!checkoutPreviewEnabled()) throw new Error("Checkout preview is unavailable.");
  const parsed = quoteInputSchema.safeParse(input);
  if (!parsed.success) return { error: "Check your basket and choose a delivery option." } as const;
  const [products, rates] = await Promise.all([getNativePublications(), getPublicShippingOptions()]);
  return previewQuote(parsed.data, products, rates);
}
