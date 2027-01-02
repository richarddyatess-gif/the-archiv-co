import type { GalleryArtwork } from "@/sanity/content";
import type { NativePublication } from "./publication";
import { formatPounds } from "@/lib/money";

export type GalleryCardArtwork = GalleryArtwork & { href?: string; soldLabel?: string };

export function nativeToGallery(product: NativePublication): GalleryCardArtwork {
  const image = (name: string, index: number) => ({
    _key: `${product.publication_id}-${index}`,
    url: `/catalog-images/${name}`,
    alt: index === 0 ? product.title : `${product.title}, additional view`,
  });
  const category = product.category === "print" || product.category === "original" ? product.category : "";
  const labels = { original: "Original artwork", print: "Print", sculpture: "Sculpture", figurine: "Figurine", other: "Other product" };
  return {
    _id: product.artwork_id,
    title: product.title,
    image: image(product.image_names[0], 0),
    images: product.image_names.slice(1).map((name, index) => image(name, index + 1)),
    category,
    categoryIds: [],
    collection: labels[product.category],
    collectionId: "",
    description: product.description,
    dimensions: product.dimensions,
    medium: product.medium,
    options: "",
    shipping: "",
    price: `${product.category === "print" ? "From " : ""}£${formatPounds(product.price_pence)}`,
    sold: product.quantity === 0,
    soldLabel: product.test_stock_status === "needs-setup" ? "STOCK SETUP NEEDED"
      : product.test_stock_status === "ready" ? "UNAVAILABLE" : "SOLD OUT",
    featured: false,
    createdAt: product.published_at,
    href: `/products/${product.artwork_id}`,
  };
}
