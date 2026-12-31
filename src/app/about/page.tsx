import type { Metadata } from "next";
import Link from "next/link";
import { GalleryShell } from "@/components/gallery-shell";

export const metadata: Metadata = { title: "About" };

export default function AboutPage() {
  return (
    <GalleryShell>
      <section className="gallery-section gallery-about">
        <p className="gallery-eyebrow">THE ARCHIV CO. / ABOUT</p>
        <h1>An independent<br /><em>archive of art.</em></h1>
        <div><p>THE ARCHIV CO. is a home for contemporary visual art: original works, photography and limited editions created to be discovered and kept.</p><Link className="gallery-link" href="/shop">EXPLORE THE COLLECTION <span aria-hidden="true">↗</span></Link></div>
      </section>
    </GalleryShell>
  );
}
