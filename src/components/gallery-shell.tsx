import Link from "next/link";
import type { ReactNode } from "react";
import { getGalleryCategories } from "@/sanity/content";

const links = [
  ["/", "Home"],
  ["/shop", "The collection"],
  ["/originals", "Originals"],
  ["/prints", "Prints"],
];

export async function GalleryShell({ children }: { children: ReactNode }) {
  const categories = await getGalleryCategories();
  return (
    <div className="gallery-site">
      <a className="gallery-skip" href="#main">Skip to content</a>
      <header className="gallery-header">
        <Link className="gallery-wordmark" href="/" aria-label="THE ARCHIV CO. home">THE ARCHIV CO<span>.</span></Link>
        <nav className="gallery-nav" aria-label="Main navigation">
          {links.map(([href, label]) => <Link key={href} href={href}>{label}</Link>)}
          {categories?.map((category) => <Link key={category._id} href={`/categories/${encodeURIComponent(category._id)}`}>{category.title}</Link>)}
          <Link href="/about">About</Link>
          <Link href="/account">Account</Link>
        </nav>
      </header>
      <main id="main">{children}</main>
      <footer className="gallery-footer">
        <div><p className="gallery-wordmark">THE ARCHIV CO<span>.</span></p><p>An independent archive of contemporary visual art.</p></div>
        <div><p>EXPLORE</p><Link href="/shop">The collection</Link><Link href="/originals">Originals</Link><Link href="/prints">Prints</Link><Link href="/about">About</Link></div>
        <p>INDEPENDENT BY NATURE.<br />ART FOR KEEPING.</p>
      </footer>
    </div>
  );
}
