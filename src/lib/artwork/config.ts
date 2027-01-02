import "server-only";

export function nativeArtworkDraftsEnabled() {
  const value = process.env.NATIVE_ARTWORK_DRAFTS_ENABLED;
  if (!value || value === "false") return false;
  if (value === "true") return true;
  throw new Error("NATIVE_ARTWORK_DRAFTS_ENABLED must be true or false.");
}

export function nativeArtworkUploadsEnabled() {
  const value = process.env.NATIVE_ARTWORK_UPLOADS_ENABLED;
  if (!value || value === "false") return false;
  if (value === "true") return true;
  throw new Error("NATIVE_ARTWORK_UPLOADS_ENABLED must be true or false.");
}

export function nativeArtworkPreviewsEnabled() {
  const value = process.env.NATIVE_ARTWORK_PREVIEWS_ENABLED;
  if (!value || value === "false") return false;
  if (value === "true") return true;
  throw new Error("NATIVE_ARTWORK_PREVIEWS_ENABLED must be true or false.");
}

export function nativeCatalogEnabled() {
  const value = process.env.NATIVE_CATALOG_ENABLED;
  if (!value || value === "false") return false;
  if (value === "true") return true;
  throw new Error("NATIVE_CATALOG_ENABLED must be true or false.");
}

export function basketEnabled() {
  const value = process.env.BASKET_ENABLED;
  if (!value || value === "false") return false;
  if (value === "true") {
    if (!nativeCatalogEnabled()) throw new Error("BASKET_ENABLED requires NATIVE_CATALOG_ENABLED.");
    return true;
  }
  throw new Error("BASKET_ENABLED must be true or false.");
}
