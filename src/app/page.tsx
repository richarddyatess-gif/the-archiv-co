import Link from "next/link";
import { GalleryShell } from "@/components/gallery-shell";
import { ArtworkGrid } from "@/components/gallery-artwork";
import { PortfolioImage } from "@/components/portfolio-image";
import { getGalleryArtwork, getGalleryCollections } from "@/sanity/content";
import { getNativePublications } from "@/lib/artwork/publication";
import { nativeToGallery, type GalleryCardArtwork } from "@/lib/artwork/catalog";

export default async function Home() {
  const [artworks, collections, native] = await Promise.all([getGalleryArtwork(), getGalleryCollections(), getNativePublications()]);
  const current: GalleryCardArtwork[] = [...(artworks ?? []), ...native.map(nativeToGallery)].filter((artwork) => !artwork.sold);
  const featured = current.find((artwork) => artwork.featured) ?? current[0];
  const latest = [...current].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 3);
  const originals = current.filter((artwork) => artwork.category === "original").slice(0, 3);
  return (
    <GalleryShell>
      <section className="gallery-hero gallery-section">
        <div className="gallery-hero-copy">
          <p className="gallery-eyebrow">INDEPENDENT ART / EST. FOR THE CURIOUS</p>
          <h1>Art worth<br /><em>keeping.</em></h1>
          <p>An independent archive of contemporary visual art. Original works and considered editions, made to be lived with.</p>
          <Link className="gallery-link" href="/shop">EXPLORE THE COLLECTION <span aria-hidden="true">↗</span></Link>
        </div>
        <div className="gallery-hero-art">
          {featured ? <Link href={featured.href ?? `/artwork/${encodeURIComponent(featured._id)}`} aria-label={`View ${featured.title}`}><PortfolioImage image={featured.image} sizes="(max-width: 700px) 100vw, 55vw" preload /><span>{featured.title} <span aria-hidden="true">↗</span></span></Link> : <div className="hero-empty"><span>THE ARCHIV CO.</span><p>A SPACE FOR WHAT&apos;S NEXT.</p></div>}
        </div>
      </section>
      <section className="gallery-section gallery-latest">
        <div className="gallery-section-heading"><div><p className="gallery-eyebrow">01 / THE COLLECTION</p><h2>Made to be<br /><em>discovered.</em></h2></div><Link className="gallery-link" href="/shop">VIEW ALL WORK <span aria-hidden="true">↗</span></Link></div>
        <ArtworkGrid artworks={latest} empty="New artwork will be shared here soon." />
      </section>
      {originals.length > 0 && <section className="gallery-section gallery-latest">
        <div className="gallery-section-heading"><div><p className="gallery-eyebrow">ONE OF ONE / ORIGINAL WORKS</p><h2>Only one.<br /><em>Entirely yours.</em></h2></div><Link className="gallery-link" href="/originals">VIEW ORIGINALS <span aria-hidden="true">↗</span></Link></div>
        <ArtworkGrid artworks={originals} empty="" />
      </section>}
      {!!collections?.length && <section className="gallery-section gallery-latest">
        <div className="gallery-section-heading"><div><p className="gallery-eyebrow">CURATED / COLLECTIONS</p><h2>Stories in<br /><em>collection.</em></h2></div></div>
        <div className="artwork-grid">
          {collections.slice(0, 3).map((collection) => <article className="artwork-card" key={collection._id}>
            <Link href={`/collections/${encodeURIComponent(collection._id)}`}>
              <div className="artwork-image">{collection.image && <PortfolioImage image={collection.image} sizes="(max-width: 700px) 90vw, 33vw" />}</div>
              <div className="artwork-caption"><div><h3>{collection.title}</h3>{collection.description && <p>{collection.description}</p>}</div><span aria-hidden="true">↗</span></div>
            </Link>
          </article>)}
        </div>
      </section>}
      <section className="gallery-statement gallery-section">
        <p className="gallery-eyebrow">02 / OUR APPROACH</p>
        <div><p>Art is personal.<br /><em>So is collecting it.</em></p><Link className="gallery-link" href="/about">THE STORY <span aria-hidden="true">↗</span></Link></div>
      </section>
      <section className="gallery-section gallery-paths">
        <Link href="/originals"><span>01 / ONE OF ONE</span><strong>Originals <span>↗</span></strong></Link>
        <Link href="/prints"><span>02 / EDITIONS</span><strong>Prints <span>↗</span></strong></Link>
      </section>
    </GalleryShell>
  );
}
