import Link from "next/link";
import { ArtworkRolloverImage, PortfolioImage } from "@/components/portfolio-image";
import type { GalleryCardArtwork } from "@/lib/artwork/catalog";

export function ArtworkGrid({ artworks, empty }: { artworks: GalleryCardArtwork[]; empty: string }) {
  if (!artworks.length) return <p className="gallery-empty">{empty}</p>;
  return (
    <div className="artwork-grid">
      {artworks.map((artwork) => (
        <article className="artwork-card" key={artwork.href ?? artwork._id}>
          <Link href={artwork.href ?? `/artwork/${encodeURIComponent(artwork._id)}`}>
            <div className="artwork-image">
              <PortfolioImage image={artwork.image} sizes="(max-width: 700px) 90vw, 33vw" />
              {artwork.images[0] && <ArtworkRolloverImage key={artwork.images[0].url} image={artwork.images[0]} sizes="(max-width: 700px) 90vw, 33vw" />}
              {artwork.sold && <span className="artwork-sold">{artwork.soldLabel ?? "SOLD"}</span>}
            </div>
            <div className="artwork-caption">
              <div><h3>{artwork.title}</h3><p>{artwork.collection || (artwork.category === "original" ? "Original artwork" : artwork.category === "print" ? "Print" : "Artwork")}</p></div>
              {!artwork.sold && artwork.price && <span>{artwork.price}</span>}
            </div>
          </Link>
        </article>
      ))}
    </div>
  );
}
