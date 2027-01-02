import { z } from "zod";
import type { NativePublication } from "./artwork/publication";

export const basketVariant = z.enum(["product", "standard-unframed", "standard-framed", "collector-unframed", "collector-framed"]);
export type BasketVariant = z.infer<typeof basketVariant>;
export const basketItemSchema = z.object({
  artwork_id: z.string().uuid(),
  variant: basketVariant,
  quantity: z.number().int().min(1).max(2000000),
});
export const basketItemsSchema = z.array(basketItemSchema).max(100).refine(
  (items) => new Set(items.map((item) => `${item.artwork_id}:${item.variant}`)).size === items.length,
);
export type BasketItem = z.infer<typeof basketItemSchema>;

export function formatBasketTotal(pence: bigint) {
  return `£${pence / BigInt(100)}.${(pence % BigInt(100)).toString().padStart(2, "0")}`;
}

export function basketVariantLabel(variant: BasketVariant) {
  if (variant === "product") return "";
  const [kind, frame] = variant.split("-");
  return `${kind === "standard" ? "Standard" : "Collector"} / ${frame === "framed" ? "Framed" : "Unframed"}`;
}

export function basketOption(product: NativePublication, variant: BasketVariant) {
  if (variant === "product") {
    return product.category === "print" ? null : { label: "", price: product.price_pence, stock: product.quantity, stockKey: "product" };
  }
  if (product.category !== "print") return null;
  const [kind, frame] = variant.split("-");
  const edition = product.print_editions.find((item) => item.edition === kind);
  if (!edition) return null;
  const price = frame === "framed" ? edition.framed_price_pence : edition.unframed_price_pence;
  if (price === null) return null;
  return {
    label: basketVariantLabel(variant),
    price, stock: edition.quantity, stockKey: kind,
  };
}

export function stockInBasket(items: BasketItem[], product: NativePublication, variant: BasketVariant) {
  const option = basketOption(product, variant);
  if (!option) return 0;
  return items.reduce((total, item) => {
    if (item.artwork_id !== product.artwork_id) return total;
    return basketOption(product, item.variant)?.stockKey === option.stockKey ? total + item.quantity : total;
  }, 0);
}
