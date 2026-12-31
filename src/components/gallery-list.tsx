import { ArtworkGrid } from "@/components/gallery-artwork";
import { GalleryShell } from "@/components/gallery-shell";
import { getGalleryArtwork, type GalleryArtwork } from "@/sanity/content";

export async function GalleryList({ eyebrow, title, description, empty, select }: {
  eyebrow: string;
  title: string;
  description: string;
  empty: string;
  select: (artwork: GalleryArtwork) => boolean;
}) {
  const artworks = await getGalleryArtwork();
  return (
    <GalleryShell>
      <section className="gallery-section gallery-list">
        <p className="gallery-eyebrow">{eyebrow}</p>
        <div className="gallery-list-heading"><h1>{title}</h1><p>{description}</p></div>
        <ArtworkGrid artworks={(artworks ?? []).filter(select)} empty={empty} />
      </section>
    </GalleryShell>
  );
}
