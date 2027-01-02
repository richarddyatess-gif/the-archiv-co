import { z } from "zod";
import type { NativePublication } from "./publication";

export const testStockRowSchema = z.object({
  artwork_id: z.string().uuid(),
  category: z.enum(["original", "print", "sculpture", "figurine", "other"]),
  stock_key: z.enum(["product", "standard", "collector"]),
  on_hand: z.number().int().min(0).max(1000000),
  held: z.number().int().min(0).max(1000000),
  available: z.number().int().min(0).max(1000000),
  sold_quantity: z.string().regex(/^\d+$/),
  edition_type: z.enum(["open", "limited"]).nullable(),
  sale_limit: z.number().int().positive().nullable(),
  revision: z.number().int().positive(),
}).refine((stock) => stock.held + stock.available === stock.on_hand);
export const testStockRowsSchema = z.array(testStockRowSchema).refine(
  (rows) => new Set(rows.map((row) => `${row.artwork_id}:${row.stock_key}`)).size === rows.length,
);
export type TestStockRow = z.infer<typeof testStockRowSchema>;

export function stockRowMatchesPublication(product: NativePublication, stock: TestStockRow) {
  if (stock.artwork_id !== product.artwork_id || stock.category !== product.category) return false;
  if (product.category !== "print") {
    return stock.stock_key === "product" && stock.edition_type === null &&
      stock.sale_limit === (product.category === "original" ? 1 : null);
  }
  const edition = product.print_editions.find((item) => item.edition === stock.stock_key);
  return !!edition && stock.edition_type === edition.edition_type && stock.sale_limit === edition.edition_size;
}

export function applyTestStock(product: NativePublication, stocks: TestStockRow[]): NativePublication {
  const rows = stocks.filter((stock) => stock.artwork_id === product.artwork_id);
  const pending = (): NativePublication => ({
    ...product, quantity: 0, test_stock_status: "needs-setup",
    print_editions: product.print_editions.map((edition) => ({ ...edition, quantity: 0 })),
  });
  if (product.category !== "print") {
    const stock = rows.find((row) => row.stock_key === "product");
    if (!stock || !stockRowMatchesPublication(product, stock)) return pending();
    return { ...product, quantity: stock.available, test_stock_status: "ready" };
  }
  if (!product.print_editions.length) return pending();
  const editions = product.print_editions.map((edition) => {
    const stock = rows.find((row) => row.stock_key === edition.edition);
    if (!stock || !stockRowMatchesPublication(product, stock)) return null;
    return { ...edition, quantity: stock.available };
  });
  const validEditions = editions.filter((edition) => edition !== null);
  if (validEditions.length !== editions.length) return pending();
  const availableEditions = validEditions.filter((edition) => edition.quantity > 0);
  return {
    ...product,
    print_editions: validEditions,
    quantity: validEditions.reduce((sum, edition) => sum + edition.quantity, 0),
    price_pence: availableEditions.length ? Math.min(...availableEditions.map((edition) => edition.unframed_price_pence)) : product.price_pence,
    test_stock_status: "ready",
  };
}
