import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ManageShell } from "@/components/manage-shell";
import { requireBusinessAdministrator } from "@/lib/auth/admin";
import { formatPounds } from "@/lib/money";
import { inventoryManagementEnabled } from "@/lib/inventory/config";
import { getGalleryArtwork } from "@/sanity/content";
import { saveInventory } from "./actions";

export const metadata: Metadata = { title: "Artwork inventory", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const inventorySchema = z.array(z.object({
  artwork_id: z.string().min(1).max(200),
  category: z.enum(["original", "print"]),
  price_pence: z.number().int().min(1).max(999999999),
  quantity: z.number().int().min(0).max(1000000),
  revision: z.number().int().positive(),
}));
const notices: Record<string, string> = {
  saved: "Inventory saved.",
  invalid: "Check the price and quantity. Originals can have at most one available.",
  conflict: "Inventory changed since this page was loaded. Review the current values and try again.",
};

export default async function InventoryPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const client = await requireBusinessAdministrator();
  if (!inventoryManagementEnabled()) notFound();
  const { data, error } = await client.rpc("list_artwork_inventory");
  if (error) throw new Error("Unable to load artwork inventory.");
  const inventory = new Map(inventorySchema.parse(data).map((item) => [item.artwork_id, item]));
  const artwork = await getGalleryArtwork();
  const { notice } = await searchParams;
  const message = typeof notice === "string" && Object.hasOwn(notices, notice) ? notices[notice] : undefined;

  return <ManageShell active="/manage/inventory"><section className="gallery-section gallery-account">
    <Link className="gallery-link" href="/manage">← BUSINESS ADMINISTRATION</Link>
    <h1>Artwork <em>inventory.</em></h1>
    <p>Prepare prices and quantities for each published original or print. Purchasing is not enabled.</p>
    <p>These values do not yet change the public price or sold label in the content studio.</p>
    {message && <p className="account-notice" role="status">{message}</p>}
    {artwork === null ? <p>Connect the content studio to manage artwork inventory.</p> :
      artwork.filter((item) => item.category).length === 0 ?
        <p>Publish artwork with an Original artwork or Print category in the content studio first.</p> :
        <div className="inventory-list">
          {artwork.filter((item) => item.category).map((item) => {
            const existing = inventory.get(item._id);
            return <form action={saveInventory} key={`${item._id}:${existing?.revision ?? 0}`} aria-label={`Inventory for ${item.title}`}>
              <h2>{item.title}</h2>
              <p>{item.category === "original" ? "Original artwork · maximum quantity 1" : "Print"}</p>
              <input type="hidden" name="artworkId" value={item._id} />
              <input type="hidden" name="revision" value={existing?.revision ?? 0} />
              <label>Price in GBP
                <input name="price" type="text" inputMode="decimal" defaultValue={existing ? formatPounds(existing.price_pence) : ""} placeholder="e.g. 45.00" required />
              </label>
              <label>Available quantity
                <input name="quantity" type="number" min="0" max={item.category === "original" ? "1" : "1000000"} step="1" defaultValue={existing?.quantity ?? ""} required />
              </label>
              <button className="account-button" type="submit">SAVE INVENTORY</button>
            </form>;
          })}
        </div>}
  </section></ManageShell>;
}
