import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GalleryShell } from "@/components/gallery-shell";
import { ArtworkGrid } from "@/components/gallery-artwork";
import { getGalleryArtwork, getGalleryCategories } from "@/sanity/content";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const category = (await getGalleryCategories())?.find((item) => item._id === id);
  return category ? { title: category.title, description: category.description || undefined } : {};
}

export default async function CategoryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [artworks, categories] = await Promise.all([getGalleryArtwork(), getGalleryCategories()]);
  const category = categories?.find((item) => item._id === id);
  if (!category) notFound();

  return <GalleryShell><section className="gallery-section gallery-list">
    <p className="gallery-eyebrow">THE ARCHIV CO. / ARTWORK</p>
    <div className="gallery-list-heading"><h1>{category.title}</h1>{category.description && <p>{category.description}</p>}</div>
    <ArtworkGrid artworks={(artworks ?? []).filter((artwork) => artwork.categoryIds.includes(id))} empty="Artwork in this category will be shared here soon." />
  </section></GalleryShell>;
}
