import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { GalleryShell } from "@/components/gallery-shell";
import { PortfolioImage } from "@/components/portfolio-image";
import { getNativePublications } from "@/lib/artwork/publication";
import { nativeToGallery } from "@/lib/artwork/catalog";
import { basketEnabled } from "@/lib/artwork/config";
import { AddToBasket } from "@/components/basket";

async function productFor(id: string) {
  if (!z.string().uuid().safeParse(id).success) return undefined;
  return (await getNativePublications()).find((product) => product.artwork_id === id);
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const product = await productFor((await params).id);
  return product ? { title: product.title, description: product.description || undefined } : {};
}

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const product = await productFor((await params).id);
  if (!product) notFound();
  const item = nativeToGallery(product);
  return <GalleryShell><article className="gallery-section artwork-detail">
    <Link className="gallery-link" href="/shop">← THE COLLECTION</Link>
    <div className="artwork-detail-layout">
      <div className="artwork-detail-images">
        {[item.image, ...item.images].map((image) =>
          <div className="artwork-detail-image" key={image.url}><PortfolioImage image={image} sizes="(max-width: 700px) 100vw, 60vw" /></div>)}
      </div>
      <div className="artwork-detail-copy">
        <p className="gallery-eyebrow">{item.collection}</p>
        <h1>{item.title}</h1>
        {item.sold ? <p className="detail-sold">{item.soldLabel ?? "SOLD OUT"}</p> : <p className="detail-price">{item.price}</p>}
        {item.description && <p className="detail-description">{item.description}</p>}
        <dl>
          {item.medium && <><dt>Medium</dt><dd>{item.medium}</dd></>}
          {item.dimensions && <><dt>Dimensions</dt><dd>{item.dimensions}</dd></>}
        </dl>
        {!item.sold && (basketEnabled() ? <AddToBasket product={product} /> : <p className="detail-note">Online purchasing is not available yet.</p>)}
      </div>
    </div>
  </article></GalleryShell>;
}
