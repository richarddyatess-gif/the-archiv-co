"use server";

import { notFound, redirect } from "next/navigation";
import { requireBusinessAdministrator } from "@/lib/auth/admin";
import { nativeArtworkDraftsEnabled } from "@/lib/artwork/config";
import { artworkDraftFields, artworkDraftIdentity } from "@/lib/artwork/draft";
import { parsePrintEdition } from "@/lib/artwork/edition";
import { parseProductDetails } from "@/lib/artwork/product";
import { parsePounds } from "@/lib/money";

export async function saveArtworkDraft(form: FormData) {
  const client = await requireBusinessAdministrator();
  if (!nativeArtworkDraftsEnabled()) notFound();

  const fields = artworkDraftFields.safeParse({
    id: form.get("id"),
    title: form.get("title"),
    category: form.get("category"),
    description: form.get("description"),
    medium: form.get("medium"),
    dimensions: form.get("dimensions"),
    revision: form.get("revision"),
  });
  if (!fields.success) redirect("/manage/artwork?notice=invalid");

  const { error } = await client.rpc("save_native_artwork_draft", {
    p_id: fields.data.id || null,
    p_title: fields.data.title,
    p_category: fields.data.category,
    p_description: fields.data.description,
    p_medium: fields.data.medium,
    p_dimensions: fields.data.dimensions,
    p_expected_revision: Number(fields.data.revision),
  });
  if (error) {
    if (error.code === "40001") redirect("/manage/artwork?notice=conflict");
    if (error.code === "22023") redirect("/manage/artwork?notice=invalid");
    console.error("Unable to save artwork draft:", error.code);
    throw new Error("Unable to save artwork draft.");
  }
  redirect("/manage/artwork?notice=saved");
}

export async function saveProductDetails(form: FormData) {
  const client = await requireBusinessAdministrator();
  if (!nativeArtworkDraftsEnabled()) notFound();
  const product = parseProductDetails(form);
  if (!product) redirect("/manage/artwork?notice=invalid-product");
  const pricePence = parsePounds(product.price);
  if (pricePence === null) redirect("/manage/artwork?notice=invalid-product");

  const { error } = await client.rpc("save_native_product_details", {
    p_artwork_id: product.artworkId,
    p_price_pence: pricePence,
    p_quantity: product.quantity,
    p_expected_revision: product.revision,
  });
  if (error) {
    if (error.code === "40001") redirect("/manage/artwork?notice=conflict");
    if (error.code === "22023") redirect("/manage/artwork?notice=invalid-product");
    console.error("Unable to save product details:", error.code);
    throw new Error("Unable to save product details.");
  }
  redirect("/manage/artwork?notice=product-saved");
}

export async function duplicateArtworkDraft(form: FormData) {
  const client = await requireBusinessAdministrator();
  if (!nativeArtworkDraftsEnabled()) notFound();

  const fields = artworkDraftIdentity.safeParse({
    id: form.get("id"),
    revision: form.get("revision"),
  });
  if (!fields.success) redirect("/manage/artwork?notice=invalid");
  const { error } = await client.rpc("duplicate_native_artwork_draft", {
    p_id: fields.data.id,
    p_expected_revision: Number(fields.data.revision),
  });
  if (error) {
    if (error.code === "40001") redirect("/manage/artwork?notice=conflict");
    console.error("Unable to duplicate artwork draft:", error.code);
    throw new Error("Unable to duplicate artwork draft.");
  }
  redirect("/manage/artwork?notice=duplicated");
}

export async function savePrintEdition(form: FormData) {
  const client = await requireBusinessAdministrator();
  if (!nativeArtworkDraftsEnabled()) notFound();
  const edition = parsePrintEdition(form);
  if (!edition) redirect("/manage/artwork?notice=invalid-edition");
  const unframedPrice = parsePounds(edition.unframedPrice);
  const framedPrice = edition.framedPrice === "" ? null : parsePounds(edition.framedPrice);
  if (unframedPrice === null || (edition.framedPrice !== "" && framedPrice === null)) {
    redirect("/manage/artwork?notice=invalid-edition");
  }

  const { error } = await client.rpc("save_native_print_edition", {
    p_artwork_id: edition.artworkId,
    p_edition: edition.edition,
    p_edition_type: edition.editionType,
    p_edition_size: edition.editionSize,
    p_quantity: edition.quantity,
    p_unframed_price_pence: unframedPrice,
    p_framed_price_pence: framedPrice,
    p_expected_revision: edition.revision,
  });
  if (error) {
    if (error.code === "40001") redirect("/manage/artwork?notice=conflict");
    if (error.code === "22023") redirect("/manage/artwork?notice=invalid-edition");
    console.error("Unable to save print edition:", error.code);
    throw new Error("Unable to save print edition.");
  }
  redirect("/manage/artwork?notice=edition-saved");
}
