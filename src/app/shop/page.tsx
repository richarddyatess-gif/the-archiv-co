import type { Metadata } from "next";
import { GalleryList } from "@/components/gallery-list";

export const metadata: Metadata = { title: "The Collection" };

export default function ShopPage() {
  return <GalleryList eyebrow="THE ARCHIV CO. / WORKS" title="The collection." description="Original works and editions, gathered in one place." empty="New artwork will be shared here soon." select={(artwork) => !artwork.sold} />;
}
