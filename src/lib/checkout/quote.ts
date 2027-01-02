import { z } from "zod";
import { basketItemsSchema, basketOption, basketVariant, stockInBasket } from "@/lib/basket";
import type { NativePublication } from "@/lib/artwork/publication";

export const shippingOptionSchema = z.object({
  id: z.string().uuid(),
  region: z.enum(["uk", "international"]),
  name: z.string().min(2).max(80),
  price_pence: z.number().int().min(0).max(999999999),
});
export type ShippingOption = z.infer<typeof shippingOptionSchema>;
export const quoteInputSchema = z.object({
  items: basketItemsSchema.min(1),
  region: z.enum(["uk", "international"]),
  shippingId: z.string().uuid(),
});
export const reviewedQuoteSchema = z.object({
  lines: z.array(z.object({
    artworkId: z.string().uuid(),
    variant: basketVariant,
    title: z.string().min(1).max(200),
    quantity: z.number().int().positive(),
    unitPrice: z.number().int().positive(),
  })).min(1).max(100),
  shippingName: z.string().min(2).max(80),
  shippingPrice: z.number().int().min(0).max(999999999),
  subtotal: z.string().regex(/^\d+$/).max(30),
  total: z.string().regex(/^\d+$/).max(30),
});

export function previewQuote(input: z.infer<typeof quoteInputSchema>, products: NativePublication[], rates: ShippingOption[]) {
  const shipping = rates.find((rate) => rate.id === input.shippingId && rate.region === input.region);
  if (!shipping) return { error: "This delivery option is no longer available. Please choose another." } as const;
  const lines: { artworkId: string; variant: typeof input.items[number]["variant"]; title: string; option: string; quantity: number; unitPrice: number }[] = [];
  for (const item of input.items) {
    const product = products.find((entry) => entry.artwork_id === item.artwork_id);
    const option = product && basketOption(product, item.variant);
    if (!product || !option || stockInBasket(input.items, product, item.variant) > option.stock) {
      return { error: "An item or its quantity is no longer available. Please review your basket." } as const;
    }
    lines.push({ artworkId: item.artwork_id, variant: item.variant, title: product.title, option: option.label, quantity: item.quantity, unitPrice: option.price });
  }
  const subtotal = lines.reduce((sum, line) => sum + BigInt(line.unitPrice) * BigInt(line.quantity), BigInt(0));
  return {
    lines, shipping: { name: shipping.name, price: shipping.price_pence },
    subtotal: subtotal.toString(), total: (subtotal + BigInt(shipping.price_pence)).toString(),
  };
}
