import Link from "next/link";
import type { ReactNode } from "react";
import { signOut } from "@/app/account/actions";
import { GalleryShell } from "@/components/gallery-shell";
import { nativeArtworkDraftsEnabled } from "@/lib/artwork/config";
import { inventoryManagementEnabled } from "@/lib/inventory/config";
import { shippingManagementEnabled } from "@/lib/shipping/config";
import { stripeTestCheckoutEnabled } from "@/lib/checkout/stripe-config";

type ManagePage = "/manage" | "/manage/artwork" | "/manage/inventory" | "/manage/shipping" | "/manage/test-orders";

export async function ManageShell({ active, children }: { active: ManagePage; children: ReactNode }) {
  const links: { href: ManagePage; label: string; enabled: boolean }[] = [
    { href: "/manage", label: "Overview & invitations", enabled: true },
    { href: "/manage/artwork", label: "Products & artwork", enabled: nativeArtworkDraftsEnabled() },
    { href: "/manage/inventory", label: "Artwork inventory", enabled: inventoryManagementEnabled() },
    { href: "/manage/shipping", label: "Shipping", enabled: shippingManagementEnabled() },
    { href: "/manage/test-orders", label: "Sandbox orders", enabled: stripeTestCheckoutEnabled() },
  ];

  return <GalleryShell><div className="manage-layout">
    <aside className="manage-sidebar">
      <p className="gallery-eyebrow">THE ARCHIV CO. / MANAGE</p>
      <nav aria-label="Business administration">
        {links.filter((link) => link.enabled).map((link) =>
          <Link key={link.href} href={link.href} aria-current={active === link.href ? "page" : undefined}>{link.label}</Link>)}
        <Link href="/admin">Content studio</Link>
      </nav>
      <form action={signOut}>
        <input type="hidden" name="from" value="manage" />
        <button className="account-button" type="submit">SIGN OUT</button>
      </form>
    </aside>
    <div className="manage-content">{children}</div>
  </div></GalleryShell>;
}
