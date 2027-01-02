import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ManageShell } from "@/components/manage-shell";
import { nativeArtworkDraftsEnabled } from "@/lib/artwork/config";
import { requireBusinessAdministrator } from "@/lib/auth/admin";
import { commerceTestFoundationEnabled } from "@/lib/checkout/stripe-config";

export const metadata: Metadata = { title: "Commerce test stock history", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const selection = z.object({
  artworkId: z.string().uuid(),
  stockKey: z.enum(["product", "standard", "collector"]),
});
const auditEntries = z.array(z.object({
  actor_id: z.string().uuid().nullable(),
  action: z.enum(["initialized", "adjusted"]),
  previous_on_hand: z.number().int().min(0).nullable(),
  new_on_hand: z.number().int().min(0),
  reason: z.string(),
  created_at: z.string(),
})).max(100);

export default async function StockHistoryPage({ searchParams }: {
  searchParams: Promise<{ artworkId?: string; stockKey?: string }>;
}) {
  const client = await requireBusinessAdministrator();
  if (!nativeArtworkDraftsEnabled() || !commerceTestFoundationEnabled()) notFound();
  const parsed = selection.safeParse(await searchParams);
  if (!parsed.success) notFound();
  const { data, error } = await client.rpc("list_commerce_inventory_adjustments", {
    p_artwork_id: parsed.data.artworkId, p_stock_key: parsed.data.stockKey,
  });
  if (error) {
    console.error("Unable to load sandbox commerce stock history:", error.code);
    throw new Error("Unable to load sandbox commerce stock history.");
  }
  const entries = auditEntries.parse(data);
  return <ManageShell active="/manage/artwork"><section className="gallery-section gallery-account">
    <Link className="gallery-link" href="/manage/artwork">← PRODUCTS &amp; ARTWORK</Link>
    <h1>Test stock <em>history.</em></h1>
    <p>Local sandbox only. Showing up to the 100 most recent entries for {parsed.data.stockKey} stock.</p>
    <p>Artwork reference: {parsed.data.artworkId}</p>
    {entries.length === 0 ? <p>No stock adjustments have been recorded.</p> :
      <div className="inventory-list">{entries.map((entry, index) => <article key={`${entry.created_at}:${index}`}>
        <h2>{entry.action === "initialized" ? "Initialized" : "Adjusted"}</h2>
        <p><time dateTime={entry.created_at}>{entry.created_at}</time> / Administrator: {entry.actor_id ?? "Account removed"}</p>
        <p>Stock: {entry.previous_on_hand === null ? "not initialized" : entry.previous_on_hand} → {entry.new_on_hand}</p>
        <p>Reason: {entry.reason}</p>
      </article>)}</div>}
  </section></ManageShell>;
}
