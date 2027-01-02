"use server";

import Stripe from "stripe";
import { notFound, redirect } from "next/navigation";
import { requireBusinessAdministrator } from "@/lib/auth/admin";
import { getStripeTestSecretKey, stripeTestConnectionEnabled } from "@/lib/checkout/stripe-config";

export async function checkStripeTestConnection() {
  await requireBusinessAdministrator();
  if (!stripeTestConnectionEnabled()) notFound();
  const key = getStripeTestSecretKey();
  if (!key) redirect("/manage?notice=stripe-key-missing");

  let notice = "stripe-connected";
  try {
    const balance = await new Stripe(key, { timeout: 10000, maxNetworkRetries: 0 }).balance.retrieve();
    if (balance.livemode) throw new Error("Stripe returned a live-mode balance.");
  } catch (error) {
    if (!(error instanceof Stripe.errors.StripeError)) throw error;
    console.error("Unable to verify the Stripe sandbox connection.");
    notice = "stripe-connection-error";
  }
  redirect(`/manage?notice=${notice}`);
}
