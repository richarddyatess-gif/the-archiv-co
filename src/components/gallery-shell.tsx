import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { getGalleryCategories } from "@/sanity/content";
import { BasketButton, BasketProvider } from "@/components/basket";
import { basketEnabled } from "@/lib/artwork/config";
import { getNativePublications } from "@/lib/artwork/publication";
import { getCurrentUser } from "@/lib/auth/user";
import { checkoutPreviewEnabled } from "@/lib/checkout/config";

const links = [
  ["/", "Home"],
  ["/shop", "The collection"],
  ["/originals", "Originals"],
  ["/prints", "Prints"],
];

export async function GalleryShell({ children }: { children: ReactNode }) {
  const enabled = basketEnabled();
  const checkoutPreview = checkoutPreviewEnabled();
  const [categories, products, user] = await Promise.all([
    getGalleryCategories(),
    enabled ? getNativePublications() : [],
    enabled ? getCurrentUser() : null,
  ]);
  const content = (
    <div className="gallery-site">
      <a className="gallery-skip" href="#main">Skip to content</a>
      <header className="gallery-header">
        <Link className="gallery-wordmark" href="/" aria-label="THE ARCHIV CO. home">
          <Image src="/brand/archiv-logo.png" alt="" width={574} height={217} loading="eager" />
        </Link>
        <nav className="gallery-nav" aria-label="Main navigation">
          {links.map(([href, label]) => <Link key={href} href={href}>{label}</Link>)}
          {categories?.map((category) => <Link key={category._id} href={`/categories/${encodeURIComponent(category._id)}`}>{category.title}</Link>)}
          <Link href="/about">About</Link>
          <Link className="header-icon" href="/account" aria-label="Account">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
              <circle cx="12" cy="8" r="3.5" /><path d="M5 20c0-4 3.1-6.5 7-6.5s7 2.5 7 6.5" />
            </svg>
          </Link>
          {enabled && <BasketButton />}
        </nav>
      </header>
      <main id="main">{children}</main>
      <footer className="gallery-footer">
        <div><Image className="gallery-wordmark" src="/brand/archiv-logo.png" alt="THE ARCHIV, designed to be remembered" width={574} height={217} /><p>An independent archive of contemporary visual art.</p></div>
        <div><p>EXPLORE</p><Link href="/shop">The collection</Link><Link href="/originals">Originals</Link><Link href="/prints">Prints</Link><Link href="/about">About</Link></div>
        <p>INDEPENDENT BY NATURE.<br />ART FOR KEEPING.</p>
      </footer>
    </div>
  );
  return enabled ? <BasketProvider key={user?.id ?? "guest"} userId={user?.id ?? null} products={products} checkoutPreview={checkoutPreview}>{content}</BasketProvider> : content;
}
