import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GalleryShell } from "@/components/gallery-shell";
import { PortfolioImage } from "@/components/portfolio-image";
import { getGalleryArtwork } from "@/sanity/content";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const artwork = (await getGalleryArtwork())?.find((item) => item._id === id);
  return artwork ? { title: artwork.title, description: artwork.description || undefined } : {};
}

export default async function ArtworkPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const artwork = (await getGalleryArtwork())?.find((item) => item._id === id);
  if (!artwork) notFound();

  return (
    <GalleryShell>
      <article className="gallery-section artwork-detail">
        <Link className="gallery-link" href={artwork.sold ? "/archive" : "/shop"}>← {artwork.sold ? "THE ARCHIVE" : "THE COLLECTION"}</Link>
        <div className="artwork-detail-layout">
          <div className="artwork-detail-images">
            <div className="artwork-detail-image"><PortfolioImage image={artwork.image} sizes="(max-width: 700px) 100vw, 60vw" /></div>
            {artwork.images.map((image) => <div className="artwork-detail-image" key={image._key}><PortfolioImage image={image} sizes="(max-width: 700px) 100vw, 60vw" /></div>)}
          </div>
          <div className="artwork-detail-copy">
            <p className="gallery-eyebrow">{artwork.collection || "THE ARCHIV CO. / ARTWORK"}</p>
            <h1>{artwork.title}</h1>
            {artwork.sold ? <p className="detail-sold">SOLD / ARCHIVED</p> : artwork.price && <p className="detail-price">{artwork.price}</p>}
            {artwork.description && <p className="detail-description">{artwork.description}</p>}
            <dl>
              {artwork.medium && <><dt>Medium</dt><dd>{artwork.medium}</dd></>}
              {artwork.dimensions && <><dt>Dimensions</dt><dd>{artwork.dimensions}</dd></>}
              {artwork.options && <><dt>Edition &amp; framing</dt><dd>{artwork.options}</dd></>}
              {artwork.shipping && <><dt>Shipping</dt><dd>{artwork.shipping}</dd></>}
            </dl>
            {!artwork.sold && <p className="detail-note">Online purchasing is not available yet.</p>}
          </div>
        </div>
      </article>
    </GalleryShell>
  );
}
