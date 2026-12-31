import type { Metadata } from "next";
import { GalleryList } from "@/components/gallery-list";

export const metadata: Metadata = { title: "Prints" };

export default function PrintsPage() {
  return <GalleryList eyebrow="THE COLLECTION / 02" title="Prints." description="Considered editions, made to be lived with." empty="Print editions will be shared here soon." select={(artwork) => artwork.category === "print" && !artwork.sold} />;
}
