import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GalleryShell } from "@/components/gallery-shell";
import { CheckoutPreview } from "@/components/checkout-preview";
import { checkoutPreviewEnabled, testOrdersEnabled } from "@/lib/checkout/config";
import { getPublicShippingOptions } from "@/lib/checkout/shipping";
import { commerceTestFoundationEnabled, stripeTestAutoTaxCheckoutEnabled, stripeTestCheckoutEnabled } from "@/lib/checkout/stripe-config";
import { getCurrentUser } from "@/lib/auth/user";

export const metadata: Metadata = { title: "Checkout preview", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function CheckoutPage() {
  if (!checkoutPreviewEnabled()) notFound();
  const commerceTestEnabled = commerceTestFoundationEnabled();
  const [rates, customer] = await Promise.all([
    getPublicShippingOptions(), commerceTestEnabled ? getCurrentUser() : null,
  ]);
  return <GalleryShell><CheckoutPreview rates={rates} testOrdersEnabled={testOrdersEnabled()}
    stripeTestEnabled={stripeTestCheckoutEnabled()} stripeAutoTaxEnabled={stripeTestAutoTaxCheckoutEnabled()}
    commerceTestEnabled={commerceTestEnabled} customerId={customer?.id ?? null} /></GalleryShell>;
}
