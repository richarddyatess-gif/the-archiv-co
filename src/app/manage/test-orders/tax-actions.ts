"use server";

import Stripe from "stripe";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireBusinessAdministrator } from "@/lib/auth/admin";
import { stripeTestTaxEnabled } from "@/lib/checkout/stripe-config";
import { stripeTestClient } from "@/lib/checkout/stripe-test-order";
import { parsePounds } from "@/lib/money";

type StripeTestTaxState = {
  error: string;
  calculation: { subtotal: number; shipping: number; tax: number; total: number } | null;
};

const text = (limit: number) => z.string().trim().min(1).max(limit)
  .refine((value) => !/[\u0000-\u001f\u007f]/.test(value));

export async function calculateSandboxTax(_previous: StripeTestTaxState, form: FormData): Promise<StripeTestTaxState> {
  await requireBusinessAdministrator();
  if (!stripeTestTaxEnabled()) notFound();
  const parsed = z.object({
    country: z.string().trim().regex(/^[A-Za-z]{2}$/).transform((value) => value.toUpperCase()),
    line1: text(200),
    city: text(100),
    state: z.string().trim().max(100).refine((value) => !/[\u0000-\u001f\u007f]/.test(value)),
    postcode: text(32),
    productTaxCode: z.string().trim().regex(/^txcd_[0-9]{8}$/),
    productAmount: z.string(),
    shippingAmount: z.string(),
  }).safeParse({
    country: form.get("country"), line1: form.get("line1"), city: form.get("city"),
    state: form.get("state"), postcode: form.get("postcode"), productTaxCode: form.get("productTaxCode"),
    productAmount: form.get("productAmount"), shippingAmount: form.get("shippingAmount"),
  });
  if (!parsed.success) return { error: "Check the fictional address, tax code and amounts.", calculation: null };
  const subtotal = parsePounds(parsed.data.productAmount);
  const shipping = parsePounds(parsed.data.shippingAmount, { allowZero: true });
  if (subtotal === null || shipping === null) return { error: "Enter valid GBP amounts.", calculation: null };

  try {
    const calculation = await stripeTestClient().tax.calculations.create({
      currency: "gbp",
      customer_details: {
        address: { country: parsed.data.country, line1: parsed.data.line1, city: parsed.data.city,
          state: parsed.data.state || undefined, postal_code: parsed.data.postcode },
        address_source: "shipping",
      },
      line_items: [{ amount: subtotal, reference: "fictional-product", tax_code: parsed.data.productTaxCode,
        tax_behavior: "exclusive" }],
      ...(shipping > 0 ? { shipping_cost: { amount: shipping, tax_behavior: "exclusive" as const } } : {}),
    });
    if (calculation.livemode !== false || calculation.currency !== "gbp" ||
      !Number.isSafeInteger(calculation.tax_amount_exclusive) || calculation.tax_amount_exclusive < 0 ||
      calculation.tax_amount_inclusive !== 0 ||
      calculation.amount_total !== subtotal + shipping + calculation.tax_amount_exclusive) {
      throw new Error("Stripe sandbox tax calculation did not match the test amounts.");
    }
    return { error: "", calculation: { subtotal, shipping, tax: calculation.tax_amount_exclusive, total: calculation.amount_total } };
  } catch (reason) {
    if (!(reason instanceof Stripe.errors.StripeError)) throw reason;
    console.error("Unable to calculate sandbox tax.");
    return { error: "Stripe could not calculate test tax. Check the fictional address, tax code and sandbox Tax settings.", calculation: null };
  }
}
