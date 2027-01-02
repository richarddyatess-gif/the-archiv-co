"use client";

import Image, { type ImageLoaderProps } from "next/image";
import { useState } from "react";
import type { PortfolioImage as ImageData } from "@/sanity/content";

function sanityLoader({ src, width, quality }: ImageLoaderProps) {
  const url = new URL(src);
  url.searchParams.set("w", String(width));
  url.searchParams.set("q", String(quality ?? 75));
  url.searchParams.set("auto", "format");
  url.searchParams.set("fit", "max");
  return url.href;
}

export function PortfolioImage({ image, sizes, preload = false, decorative = false, onLoad, onError }: {
  image: ImageData;
  sizes: string;
  preload?: boolean;
  decorative?: boolean;
  onLoad?: () => void;
  onError?: () => void;
}) {
  const local = image.url.startsWith("/catalog-images/");
  return <Image loader={local ? undefined : sanityLoader} unoptimized={local} src={image.url} alt={decorative ? "" : image.alt} fill sizes={sizes} preload={preload}
    onLoad={onLoad} onError={onError} />;
}

export function ArtworkRolloverImage({ image, sizes }: { image: ImageData; sizes: string }) {
  const [loaded, setLoaded] = useState(false);
  return <div className={`artwork-image-rollover${loaded ? " is-loaded" : ""}`} aria-hidden="true">
    <PortfolioImage image={image} sizes={sizes} decorative onLoad={() => setLoaded(true)}
      onError={() => {
        setLoaded(false);
        console.error("Unable to load artwork rollover image.");
      }} />
  </div>;
}
