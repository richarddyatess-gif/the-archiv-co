import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { GalleryShell } from "@/components/gallery-shell";
import { ArtworkGrid } from "@/components/gallery-artwork";
import { getGalleryArtwork, getGalleryCollections } from "@/sanity/content";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const collection = (await getGalleryCollections())?.find((item) => item._id === id);
  return collection ? { title: collection.title, description: collection.description || undefined } : {};
}

export default async function CollectionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [artworks, collections] = await Promise.all([getGalleryArtwork(), getGalleryCollections()]);
  const collection = collections?.find((item) => item._id === id);
  if (!collection) notFound();

  return <GalleryShell><section className="gallery-section gallery-list">
    <p className="gallery-eyebrow">THE ARCHIV CO. / COLLECTION</p>
    <div className="gallery-list-heading"><h1>{collection.title}</h1>{collection.description && <p>{collection.description}</p>}</div>
    <ArtworkGrid artworks={(artworks ?? []).filter((artwork) => artwork.collectionId === id && !artwork.sold)} empty="Artwork from this collection will be shared here soon." />
  </section></GalleryShell>;
}
