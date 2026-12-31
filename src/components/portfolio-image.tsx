"use client";

import Image, { type ImageLoaderProps } from "next/image";
import type { PortfolioImage as ImageData } from "@/sanity/content";

function sanityLoader({ src, width, quality }: ImageLoaderProps) {
  const url = new URL(src);
  url.searchParams.set("w", String(width));
  url.searchParams.set("q", String(quality ?? 75));
  url.searchParams.set("auto", "format");
  url.searchParams.set("fit", "max");
  return url.href;
}

export function PortfolioImage({ image, sizes, preload = false }: { image: ImageData; sizes: string; preload?: boolean }) {
  return <Image loader={sanityLoader} src={image.url} alt={image.alt} fill sizes={sizes} preload={preload} />;
}
