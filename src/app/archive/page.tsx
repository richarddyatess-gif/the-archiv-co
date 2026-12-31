import type { Metadata } from "next";
import { GalleryList } from "@/components/gallery-list";

export const metadata: Metadata = { title: "The Archive" };

export default function ArchivePage() {
  return <GalleryList eyebrow="THE ARCHIV CO. / PAST WORK" title="The archive." description="Sold works, kept here as part of the story." empty="Sold artwork will be added to the archive." select={(artwork) => artwork.sold} />;
}
