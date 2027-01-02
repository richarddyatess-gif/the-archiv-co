"use client";

import Image from "next/image";
import { createBrowserClient } from "@supabase/ssr";
import { useEffect, useState } from "react";
import { artworkOriginalBucket } from "@/lib/artwork/original";
import { artworkPreviewBucket, artworkPreviewEvent, artworkPreviewName } from "@/lib/artwork/preview";

export function ArtworkThumbnail({ draftId, title, projectUrl, publishableKey }: {
  draftId: string; title: string; projectUrl: string; publishableKey: string;
}) {
  const [imageUrl, setImageUrl] = useState("");
  const [message, setMessage] = useState("Loading image preview…");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    function update(event: Event) {
      if (event instanceof CustomEvent && event.detail === draftId) {
        setImageUrl("");
        setMessage("Loading image preview…");
        setRefresh((value) => value + 1);
      }
    }
    window.addEventListener(artworkPreviewEvent, update);
    return () => window.removeEventListener(artworkPreviewEvent, update);
  }, [draftId]);

  useEffect(() => {
    let active = true;
    let objectUrl = "";
    const client = createBrowserClient(projectUrl, publishableKey);
    async function load() {
      const { data: originals, error } = await client.storage.from(artworkOriginalBucket).list(draftId, {
        limit: 1, sortBy: { column: "created_at", order: "asc" },
      });
      if (!active) return;
      if (error) {
        console.error("Unable to list product images:", error.message);
        setMessage("Image preview unavailable.");
        return;
      }
      if (!originals.length) {
        setMessage("No image uploaded yet.");
        return;
      }
      const previewName = artworkPreviewName(originals[0].name);
      if (!previewName) {
        console.error("Unrecognised artwork original name.");
        setMessage("Image preview unavailable.");
        return;
      }
      const { data: previews, error: listError } = await client.storage.from(artworkPreviewBucket).list(draftId, {
        search: previewName, limit: 100,
      });
      if (!active) return;
      if (listError) {
        console.error("Unable to list product previews:", listError.message);
        setMessage("Image preview unavailable.");
        return;
      }
      if (!previews.some((preview) => preview.name === previewName && preview.id)) {
        setMessage("Open this product to prepare its image preview.");
        return;
      }
      const { data, error: downloadError } = await client.storage.from(artworkPreviewBucket).download(`${draftId}/${previewName}`);
      if (!active) return;
      if (downloadError || !data) {
        console.error("Unable to download product preview:", downloadError?.message);
        setMessage("Image preview unavailable.");
        return;
      }
      objectUrl = URL.createObjectURL(data);
      setImageUrl(objectUrl);
      setMessage("");
    }
    void load().catch((error: unknown) => {
      console.error("Unable to load product preview:", error);
      if (active) setMessage("Image preview unavailable.");
    });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [draftId, projectUrl, publishableKey, refresh]);

  return imageUrl
    ? <Image src={imageUrl} alt={`${title} preview`} fill unoptimized sizes="(max-width: 700px) 90vw, 260px"
      onError={() => { setImageUrl(""); setMessage("Image preview unavailable."); console.error("Unable to display product preview."); }} />
    : <small role="status">{message}</small>;
}
