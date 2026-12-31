import type { Metadata } from "next";
import { GalleryList } from "@/components/gallery-list";

export const metadata: Metadata = { title: "Original Artwork" };

export default function OriginalsPage() {
  return <GalleryList eyebrow="THE COLLECTION / 01" title="Originals." description="One-of-one works, each with a story of its own." empty="Original artwork will be shared here soon." select={(artwork) => artwork.category === "original" && !artwork.sold} />;
}
