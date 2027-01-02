import { z } from "zod";

const integer = z.string().regex(/^(0|[1-9]\d{0,6})$/).transform(Number);

export const printEditionFields = z.object({
  artworkId: z.string().uuid(),
  edition: z.enum(["standard", "collector"]),
  editionType: z.enum(["open", "limited"]),
  editionSize: z.union([z.literal("").transform(() => null), integer]),
  quantity: integer,
  unframedPrice: z.string().max(20),
  framedPrice: z.string().max(20),
  revision: z.string().regex(/^(0|[1-9]\d{0,9})$/).transform(Number),
}).superRefine((value, context) => {
  if (value.quantity > 1000000 || value.revision > 2147483647 ||
      (value.editionType === "open" && value.editionSize !== null) ||
      (value.editionType === "limited" && (value.editionSize === null ||
        value.editionSize < 1 || value.editionSize > 1000000 || value.quantity > value.editionSize))) {
    context.addIssue({ code: "custom", message: "Invalid print edition." });
  }
});

export function parsePrintEdition(form: FormData) {
  const result = printEditionFields.safeParse({
    artworkId: form.get("artworkId"),
    edition: form.get("edition"),
    editionType: form.get("editionType"),
    editionSize: form.get("editionSize"),
    quantity: form.get("quantity"),
    unframedPrice: form.get("unframedPrice"),
    framedPrice: form.get("framedPrice"),
    revision: form.get("revision"),
  });
  return result.success ? result.data : null;
}
