import { z } from "zod";
import { nativeCatalogEnabled } from "@/lib/artwork/config";
import { createPublicCatalogClient, nativeGalleryBucket } from "@/lib/artwork/publication";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string; name: string }> }) {
  if (!nativeCatalogEnabled()) return new Response(null, { status: 404 });
  const { id, name } = await params;
  if (!z.string().uuid().safeParse(id).success ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-[12]\.webp$/.test(name)) {
    return new Response(null, { status: 404 });
  }
  const { data, error } = await createPublicCatalogClient().storage.from(nativeGalleryBucket).download(`${id}/${name}`);
  if (error || !data) {
    if (error && ![400, 403, 404].includes(error.status ?? 0)) {
      console.error("Unable to read published image:", error.status);
      return new Response(null, { status: 502 });
    }
    return new Response(null, { status: 404 });
  }
  return new Response(data, { headers: {
    "Content-Type": "image/webp",
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  } });
}
