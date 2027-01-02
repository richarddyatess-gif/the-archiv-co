import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ManageShell } from "@/components/manage-shell";
import { requireBusinessAdministrator } from "@/lib/auth/admin";
import { formatPounds } from "@/lib/money";
import { shippingManagementEnabled } from "@/lib/shipping/config";
import { saveShippingRate } from "./actions";

export const metadata: Metadata = { title: "Shipping settings", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const ratesSchema = z.array(z.object({
  id: z.string().uuid(),
  region: z.enum(["uk", "international"]),
  name: z.string().min(2).max(80),
  price_pence: z.number().int().min(0).max(999999999),
  enabled: z.boolean(),
  revision: z.number().int().positive(),
}));
type Rate = z.infer<typeof ratesSchema>[number];

const notices: Record<string, string> = {
  saved: "Shipping option saved.",
  invalid: "Check the name, destination and price.",
  duplicate: "A shipping option with that name already exists for this destination.",
  conflict: "This shipping option changed since the page was loaded. Review it and try again.",
};

function ShippingForm({ rate }: { rate?: Rate }) {
  return <form action={saveShippingRate} aria-label={rate ? `Shipping option ${rate.name}` : "New shipping option"}>
    <h2>{rate ? rate.name : "Add a shipping option"}</h2>
    <input type="hidden" name="id" value={rate?.id ?? ""} />
    <input type="hidden" name="revision" value={rate?.revision ?? 0} />
    <label>Option name
      <input name="name" type="text" minLength={2} maxLength={80} defaultValue={rate?.name ?? ""} placeholder="e.g. Standard delivery" required />
    </label>
    <label>Destination
      <select name="region" defaultValue={rate?.region ?? "uk"}>
        <option value="uk">United Kingdom</option>
        <option value="international">International</option>
      </select>
    </label>
    <label>Price per order in GBP
      <input name="price" type="text" inputMode="decimal" defaultValue={rate ? formatPounds(rate.price_pence) : ""} placeholder="e.g. 5.00" required />
    </label>
    <label className="shipping-enabled">
      <input name="enabled" type="checkbox" defaultChecked={rate?.enabled ?? true} /> Enabled
    </label>
    <button className="account-button" type="submit">{rate ? "SAVE OPTION" : "ADD OPTION"}</button>
  </form>;
}

export default async function ShippingPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const client = await requireBusinessAdministrator();
  if (!shippingManagementEnabled()) notFound();
  const { data, error } = await client.rpc("list_shipping_rates");
  if (error) throw new Error("Unable to load shipping settings.");
  const rates = ratesSchema.parse(data);
  const { notice } = await searchParams;
  const message = typeof notice === "string" && Object.hasOwn(notices, notice) ? notices[notice] : undefined;

  return <ManageShell active="/manage/shipping"><section className="gallery-section gallery-account">
    <Link className="gallery-link" href="/manage">← BUSINESS ADMINISTRATION</Link>
    <h1>Shipping <em>settings.</em></h1>
    <p>Prepare flat delivery options charged once per order for the UK and international destinations.</p>
    <p>These settings are not connected to checkout yet. International restrictions, duties and taxes must be configured before sales.</p>
    {message && <p className="account-notice" role="status">{message}</p>}
    <div className="inventory-list">
      <ShippingForm />
      {rates.map((rate) => <ShippingForm key={`${rate.id}:${rate.revision}`} rate={rate} />)}
    </div>
  </section></ManageShell>;
}
