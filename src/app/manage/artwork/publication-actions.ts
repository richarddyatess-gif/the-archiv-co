"use server";

import { randomUUID } from "node:crypto";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { requireBusinessAdministrator } from "@/lib/auth/admin";
import { nativeArtworkDraftsEnabled, nativeCatalogEnabled } from "@/lib/artwork/config";
import { artworkDraftIdentity } from "@/lib/artwork/draft";
import { makePublicDerivative } from "@/lib/artwork/derivative";
import { artworkOriginalBucket, validateArtworkOriginal } from "@/lib/artwork/original";
import { artworkPreviewName } from "@/lib/artwork/preview";
import { createPublishingClient, nativeGalleryBucket } from "@/lib/artwork/publication";

const publicationId = z.union([z.literal(""), z.string().uuid()]);
const revision = z.string().regex(/^(0|[1-9]\d{0,9})$/).refine((value) => Number(value) <= 2147483647);

export async function publishArtwork(form: FormData) {
  const client = await requireBusinessAdministrator();
  if (!nativeArtworkDraftsEnabled() || !nativeCatalogEnabled()) notFound();
  const fields = artworkDraftIdentity.safeParse({ id: form.get("id"), revision: form.get("revision") });
  const current = publicationId.safeParse(form.get("publicationId"));
  const settings = z.object({ product: revision, standard: revision, collector: revision }).safeParse({
    product: form.get("productRevision"), standard: form.get("standardRevision"), collector: form.get("collectorRevision"),
  });
  if (!fields.success || !current.success || !settings.success || form.get("confirm") !== "yes") redirect("/manage/artwork?notice=publication-invalid");

  const { data: originals, error: listError } = await client.storage.from(artworkOriginalBucket).list(fields.data.id, {
    limit: 2, sortBy: { column: "created_at", order: "asc" },
  });
  if (listError) {
    console.error("Unable to list originals for publication:", listError.message);
    throw new Error("Unable to list originals for publication.");
  }
  if (!originals.length || originals.some((original) => !original.id || !artworkPreviewName(original.name))) {
    redirect("/manage/artwork?notice=publication-image");
  }

  const service = createPublishingClient();
  const newPublicationId = randomUUID();
  const names: string[] = [];
  for (const [index, original] of originals.entries()) {
    const { data, error } = await client.storage.from(artworkOriginalBucket).download(`${fields.data.id}/${original.name}`);
    if (error || !data) {
      console.error("Unable to read original for publication:", error?.message);
      throw new Error("Unable to read original for publication.");
    }
    if (!validateArtworkOriginal(data, new Uint8Array(await data.slice(0, 8).arrayBuffer()))) {
      redirect("/manage/artwork?notice=publication-image");
    }
    let derivative: Buffer;
    try {
      derivative = await makePublicDerivative(new Uint8Array(await data.arrayBuffer()));
    } catch (processingError) {
      console.error("Unable to process original for publication:", processingError);
      redirect("/manage/artwork?notice=publication-image");
    }
    const name = `${fields.data.id}/${newPublicationId}-${index + 1}.webp`;
    const { error: uploadError } = await service.storage.from(nativeGalleryBucket).upload(name, derivative, {
      contentType: "image/webp", upsert: false,
    });
    if (uploadError) {
      console.error("Unable to store publication image:", uploadError.message);
      throw new Error("Unable to store publication image.");
    }
    names.push(name);
  }
  const { error } = await service.rpc("publish_native_artwork", {
    p_artwork_id: fields.data.id,
    p_expected_revision: Number(fields.data.revision),
    p_expected_publication_id: current.data || null,
    p_publication_id: newPublicationId,
    p_image_names: names,
    p_product_revision: Number(settings.data.product),
    p_standard_revision: Number(settings.data.standard),
    p_collector_revision: Number(settings.data.collector),
  });
  if (error) {
    if (error.code === "40001") redirect("/manage/artwork?notice=conflict");
    if (error.code === "22023") redirect("/manage/artwork?notice=publication-invalid");
    console.error("Unable to publish product:", error.code);
    throw new Error("Unable to publish product.");
  }
  redirect("/manage/artwork?notice=published");
}

export async function unpublishArtwork(form: FormData) {
  await requireBusinessAdministrator();
  if (!nativeArtworkDraftsEnabled() || !nativeCatalogEnabled()) notFound();
  const fields = z.object({ id: z.string().uuid(), publicationId: z.string().uuid() }).safeParse({
    id: form.get("id"), publicationId: form.get("publicationId"),
  });
  if (!fields.success || form.get("confirm") !== "yes") redirect("/manage/artwork?notice=publication-invalid");
  const { error } = await createPublishingClient().rpc("unpublish_native_artwork", {
    p_artwork_id: fields.data.id, p_publication_id: fields.data.publicationId,
  });
  if (error) {
    if (error.code === "40001") redirect("/manage/artwork?notice=conflict");
    console.error("Unable to unpublish product:", error.code);
    throw new Error("Unable to unpublish product.");
  }
  redirect("/manage/artwork?notice=unpublished");
}
