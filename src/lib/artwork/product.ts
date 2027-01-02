import { z } from "zod";

const productFields = z.object({
  artworkId: z.string().uuid(),
  price: z.string().max(20),
  quantity: z.string().regex(/^(0|[1-9]\d{0,6})$/).transform(Number),
  revision: z.string().regex(/^(0|[1-9]\d{0,9})$/).transform(Number),
}).refine(({ quantity, revision }) => quantity <= 1000000 && revision <= 2147483647);

export function parseProductDetails(form: FormData) {
  const result = productFields.safeParse({
    artworkId: form.get("artworkId"),
    price: form.get("price"),
    quantity: form.get("quantity"),
    revision: form.get("revision"),
  });
  return result.success ? result.data : null;
}
