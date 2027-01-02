import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ManageShell } from "@/components/manage-shell";
import { ManageDialog } from "@/components/manage-dialog";
import { ManageProductGrid } from "@/components/manage-product-grid";
import { ArtworkOriginals } from "@/components/artwork-originals";
import { ArtworkThumbnail } from "@/components/artwork-thumbnail";
import { requireBusinessAdministrator } from "@/lib/auth/admin";
import { getAuthConfig } from "@/lib/auth/config";
import { nativeArtworkDraftsEnabled, nativeArtworkUploadsEnabled, nativeArtworkPreviewsEnabled, nativeCatalogEnabled } from "@/lib/artwork/config";
import { getLocalTestStock, getNativePublications, type NativePublication } from "@/lib/artwork/publication";
import { stockRowMatchesPublication, testStockRowsSchema, type TestStockRow } from "@/lib/artwork/test-stock";
import { testOrdersEnabled } from "@/lib/checkout/config";
import { commerceTestFoundationEnabled } from "@/lib/checkout/stripe-config";
import { formatPounds } from "@/lib/money";
import { duplicateArtworkDraft, saveArtworkDraft, savePrintEdition, saveProductDetails } from "./actions";
import { publishArtwork, unpublishArtwork } from "./publication-actions";
import { adjustTestStock, initializeTestStock } from "./test-stock-actions";
import { adjustCommerceStock, initializeCommerceStock } from "./commerce-stock-actions";

export const metadata: Metadata = { title: "Products and artwork", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const draftSchema = z.object({
  id: z.string().uuid(),
  title: z.string().min(1).max(200),
  category: z.enum(["original", "print", "sculpture", "figurine", "other"]),
  description: z.string().max(10000),
  medium: z.string().max(500),
  dimensions: z.string().max(500),
  revision: z.number().int().positive(),
});
type Draft = z.infer<typeof draftSchema>;

const editionSchema = z.object({
  artwork_id: z.string().uuid(),
  edition: z.enum(["standard", "collector"]),
  edition_type: z.enum(["open", "limited"]),
  edition_size: z.number().int().positive().nullable(),
  quantity: z.number().int().min(0).max(1000000),
  unframed_price_pence: z.number().int().positive(),
  framed_price_pence: z.number().int().positive().nullable(),
  currency: z.literal("GBP"),
  revision: z.number().int().positive(),
});
type Edition = z.infer<typeof editionSchema>;

const productSchema = z.object({
  artwork_id: z.string().uuid(),
  price_pence: z.number().int().positive(),
  quantity: z.number().int().min(0).max(1000000),
  revision: z.number().int().positive(),
});
type Product = z.infer<typeof productSchema>;

const categoryLabels: Record<Draft["category"], string> = {
  original: "Original artwork",
  print: "Print",
  sculpture: "Sculpture",
  figurine: "Figurine",
  other: "Other product",
};

const notices: Record<string, string> = {
  saved: "Artwork draft saved.",
  duplicated: "Saved details duplicated. Images, pricing and stock were not copied.",
  invalid: "Check the product details and try again. Original artwork can have at most one available; adjust its quantity before changing its type.",
  conflict: "This artwork changed since the page was loaded. Review the current values and try again.",
  "edition-saved": "Print edition settings saved.",
  "invalid-edition": "Check the edition type, size, quantity and GBP prices. Save the artwork as a print first.",
  "product-saved": "Price and stock saved.",
  "invalid-product": "Check the GBP price and stock quantity. Original artwork can have at most one available.",
  published: "Product published. Future edits stay private until published again.",
  unpublished: "Product removed from the public gallery.",
  "publication-invalid": "Set a price and stock, confirm the action, and try again.",
  "publication-image": "Add a readable JPEG or PNG image under 50 MB and 40 million pixels before publishing.",
  "test-stock-started": "Local test stock initialized from the published product.",
  "test-stock-saved": "Local test stock updated. Draft stock has not changed.",
  "test-stock-conflict": "The publication or test stock changed. Reload and review the current values.",
  "test-stock-invalid": "Test stock was not changed. Check held quantities, edition limits and the published product.",
  "commerce-stock-started": "Commerce test stock initialized. The legacy test ledger was not changed.",
  "commerce-stock-saved": "Commerce test stock updated and recorded in the audit history.",
  "commerce-stock-conflict": "The publication or commerce test stock changed. Reload and review it.",
  "commerce-stock-invalid": "Commerce test stock was not changed. Check the quantity, reason, held stock and edition limit.",
};

function CommerceStockForms({ publication, stocks }: { publication: NativePublication; stocks: TestStockRow[] }) {
  const rows = stocks.filter((stock) => stock.artwork_id === publication.artwork_id);
  const keys: TestStockRow["stock_key"][] = publication.category === "print"
    ? publication.print_editions.map((edition) => edition.edition) : ["product"];
  const categoryChanged = rows.some((stock) => stock.category !== publication.category);
  return <section aria-label={`Commerce test stock for ${publication.title}`}>
    <h3>Commerce foundation test stock</h3>
    <p>Local sandbox only. Enter synthetic quantities explicitly; this does not change legacy test stock or real inventory.
      Framed and unframed prints share their edition balance.</p>
    {categoryChanged && <p className="basket-warning">The published product type differs from existing commerce stock. Reconciliation is required.</p>}
    {keys.map((key) => {
      const stock = rows.find((row) => row.stock_key === key);
      const edition = publication.print_editions.find((item) => item.edition === key);
      const label = key === "product" ? "Product" : key === "standard" ? "Standard edition" : "Collector edition";
      const compatible = !categoryChanged && (!stock || stockRowMatchesPublication(publication, stock));
      const limit = stock?.sale_limit ?? (key === "product" && publication.category === "original" ? 1 : edition?.edition_size ?? null);
      const max = limit === null ? 1000000 : stock ? Number(BigInt(limit) - BigInt(stock.sold_quantity)) : limit;
      const history = `/manage/artwork/stock-history?artworkId=${publication.artwork_id}&stockKey=${key}`;
      return <div key={key}>
        <h4>{label}</h4>
        {stock && <p>Available: {stock.available} / Held: {stock.held} / Simulated sales: {stock.sold_quantity}
          {stock.sale_limit !== null && ` / Sale limit: ${stock.sale_limit}`}</p>}
        {!compatible ? <p className="basket-warning">Published settings differ from commerce stock. Reconciliation is required before changes.</p> :
          <form action={stock ? adjustCommerceStock : initializeCommerceStock}>
            <input type="hidden" name="id" value={publication.artwork_id} />
            <input type="hidden" name="publicationId" value={publication.publication_id} />
            <input type="hidden" name="stockKey" value={key} />
            {stock && <input type="hidden" name="revision" value={stock.revision} />}
            <label>Total test stock (including holds)
              <input name="quantity" type="number" min={stock?.held ?? 0} max={max} step="1"
                defaultValue={stock?.on_hand} required />
            </label>
            <label>Reason <input name="reason" maxLength={500} required /></label>
            <button className="account-button" type="submit">{stock ? "UPDATE COMMERCE TEST STOCK" : "SET UP COMMERCE TEST STOCK"}</button>
          </form>}
        {stock && <Link className="account-text-link" href={history}>View test stock audit history</Link>}
      </div>;
    })}
    {rows.filter((row) => !keys.includes(row.stock_key)).map((row) =>
      <p key={row.stock_key}>Previous {row.stock_key} balance:{" "}
        <Link className="account-text-link" href={`/manage/artwork/stock-history?artworkId=${publication.artwork_id}&stockKey=${row.stock_key}`}>View audit history</Link>
      </p>)}
  </section>;
}

function TestStockForms({ publication, stocks }: { publication: NativePublication; stocks: TestStockRow[] }) {
  const rows = stocks.filter((stock) => stock.artwork_id === publication.artwork_id);
  return <section aria-label={`Local test stock for ${publication.title}`}>
    <h3>Local test stock</h3>
    <p>Simulation only. This changes test availability immediately, not the saved draft quantity or real stock. Total includes items currently held.</p>
    {!rows.length ? <form action={initializeTestStock}>
      <p>Set up test stock once using this published product&apos;s quantities.</p>
      <input type="hidden" name="id" value={publication.artwork_id} />
      <input type="hidden" name="publicationId" value={publication.publication_id} />
      <button className="account-button" type="submit">SET UP TEST STOCK</button>
    </form> : publication.test_stock_status !== "ready" ?
      <p className="basket-warning">Published product or edition settings differ from test stock. Reconciliation is required before adjusting it.</p> :
      rows.filter((stock) => publication.category === "print"
        ? publication.print_editions.some((edition) => edition.edition === stock.stock_key)
        : stock.stock_key === "product").map((stock) => <form action={adjustTestStock} key={stock.stock_key}>
        <h4>{stock.stock_key === "product" ? "Product" : stock.stock_key === "standard" ? "Standard edition" : "Collector edition"}</h4>
        <p>Available: {stock.available} / Held: {stock.held} / Simulated sales: {stock.sold_quantity}
          {stock.sale_limit !== null && ` / Sale limit: ${stock.sale_limit}`}</p>
        <input type="hidden" name="id" value={publication.artwork_id} />
        <input type="hidden" name="publicationId" value={publication.publication_id} />
        <input type="hidden" name="stockKey" value={stock.stock_key} />
        <input type="hidden" name="revision" value={stock.revision} />
        <label>Total test stock (including holds)
          <input name="quantity" type="number" min={stock.held} max="1000000" step="1" defaultValue={stock.on_hand} required />
        </label>
        <button className="account-button" type="submit">UPDATE TEST STOCK</button>
      </form>)}
  </section>;
}

function ProductForm({ draft, product }: { draft: Draft; product?: Product }) {
  return <form action={saveProductDetails} aria-label={`Price and stock for ${draft.title}`}>
    <h3>Price and stock</h3>
    <p>{draft.category === "original" ? "Original artwork can have at most one available." : "One price and quantity for this product."}</p>
    <input type="hidden" name="artworkId" value={draft.id} />
    <input type="hidden" name="revision" value={product?.revision ?? 0} />
    <label>Price in GBP
      <input name="price" inputMode="decimal" defaultValue={product ? formatPounds(product.price_pence) : ""} placeholder="e.g. 45.00" required />
    </label>
    <label>Available quantity
      <input name="quantity" type="number" min="0" max={draft.category === "original" ? "1" : "1000000"} step="1" defaultValue={product?.quantity ?? ""} required />
    </label>
    <button className="account-button" type="submit">SAVE PRICE AND STOCK</button>
  </form>;
}

function EditionForm({ draft, kind, edition }: { draft: Draft; kind: "standard" | "collector"; edition?: Edition }) {
  const label = kind === "standard" ? "Standard" : "Collector";
  return <form action={savePrintEdition} aria-label={`${label} edition for ${draft.title}`}>
    <h2>{label} edition</h2>
    <input type="hidden" name="artworkId" value={draft.id} />
    <input type="hidden" name="edition" value={kind} />
    <input type="hidden" name="revision" value={edition?.revision ?? 0} />
    <label>Edition type <select name="editionType" defaultValue={edition?.edition_type ?? "open"}>
      <option value="open">Open edition</option>
      <option value="limited">Limited edition</option>
    </select></label>
    <label>Edition size (limited only; leave blank for open)
      <input name="editionSize" type="number" min="1" max="1000000" step="1" defaultValue={edition?.edition_size ?? ""} />
    </label>
    <label>Available quantity (shared by framed and unframed)
      <input name="quantity" type="number" min="0" max="1000000" step="1" defaultValue={edition?.quantity ?? ""} required />
    </label>
    <label>Unframed price in GBP
      <input name="unframedPrice" inputMode="decimal" defaultValue={edition ? formatPounds(edition.unframed_price_pence) : ""} required />
    </label>
    <label>Framed price in GBP (optional)
      <input name="framedPrice" inputMode="decimal" defaultValue={edition?.framed_price_pence ? formatPounds(edition.framed_price_pence) : ""} />
    </label>
    <button className="account-button" type="submit">SAVE {label.toUpperCase()} EDITION</button>
  </form>;
}

function DraftForm({ draft }: { draft?: Draft }) {
  return <form action={saveArtworkDraft} aria-label={draft ? `Edit draft ${draft.title}` : "New artwork draft"}>
    <h3>{draft ? "Product details" : "Start with the basics"}</h3>
    <input type="hidden" name="id" value={draft?.id ?? ""} />
    <input type="hidden" name="revision" value={draft?.revision ?? 0} />
    <label>Title <input name="title" defaultValue={draft?.title ?? ""} maxLength={200} required /></label>
    <label>Product type <select name="category" defaultValue={draft?.category ?? "original"}>
      {Object.entries(categoryLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select></label>
    <label>Description <textarea name="description" defaultValue={draft?.description ?? ""} maxLength={10000} rows={4} /></label>
    <label>Medium and materials <input name="medium" defaultValue={draft?.medium ?? ""} maxLength={500} /></label>
    <label>Dimensions <input name="dimensions" defaultValue={draft?.dimensions ?? ""} maxLength={500} /></label>
    <button className="account-button" type="submit">{draft ? "SAVE DETAILS" : "CREATE DRAFT"}</button>
  </form>;
}

export default async function ArtworkDraftsPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const client = await requireBusinessAdministrator();
  if (!nativeArtworkDraftsEnabled()) notFound();
  const { data, error } = await client.rpc("list_native_artwork_drafts");
  if (error) throw new Error("Unable to load artwork drafts.");
  const drafts = z.array(draftSchema).parse(data);
  const { data: editionData, error: editionError } = await client.rpc("list_native_print_editions");
  if (editionError) throw new Error("Unable to load print edition settings.");
  const editions = z.array(editionSchema).parse(editionData);
  const { data: productData, error: productError } = await client.rpc("list_native_product_details");
  if (productError) throw new Error("Unable to load product pricing and stock.");
  const products = z.array(productSchema).parse(productData);
  const uploadsEnabled = nativeArtworkUploadsEnabled();
  const previewsEnabled = uploadsEnabled && nativeArtworkPreviewsEnabled();
  const publishingEnabled = nativeCatalogEnabled();
  const testStockEnabled = testOrdersEnabled();
  const commerceStockEnabled = commerceTestFoundationEnabled();
  const publications = await getNativePublications("legacy");
  const testStock = testStockEnabled ? await getLocalTestStock() : [];
  let commerceStock: TestStockRow[] = [];
  if (commerceStockEnabled) {
    const result = await client.rpc("list_commerce_inventory");
    if (result.error) {
      console.error("Unable to load sandbox commerce inventory:", result.error.code);
      throw new Error("Unable to load sandbox commerce inventory.");
    }
    commerceStock = testStockRowsSchema.parse(result.data);
  }
  const uploadConfig = uploadsEnabled ? getAuthConfig() : null;
  if (uploadsEnabled && !uploadConfig) throw new Error("Artwork uploads require Supabase configuration.");
  const { notice } = await searchParams;
  const message = typeof notice === "string" && Object.hasOwn(notices, notice) ? notices[notice] : undefined;

  return <ManageShell active="/manage/artwork"><section className="gallery-section gallery-account">
    <Link className="gallery-link" href="/manage">← BUSINESS ADMINISTRATION</Link>
    <h1>Products <em>&amp; artwork.</em></h1>
    <p>Add prints, originals, sculptures, figurines and other products. New products and edits stay private until published.</p>
    <p>After creating a draft, open it to add images, pricing and stock.{publishingEnabled ? " Published products appear in the collection; online purchasing is not available yet." : " These details do not appear in the public gallery or enable sales yet. Continue managing public artwork in the content studio."}</p>
    {commerceStockEnabled && <p className="account-notice">The catalogue uses separate commerce foundation test stock. The legacy test stock controls below do not change it.</p>}
    {message && <p className="account-notice" role="status">{message}</p>}
    <ManageDialog button="+ ADD PRODUCT" title="Add a product"><div className="inventory-list manage-dialog-forms">
      {message && <p className="account-notice" role="status">{message}</p>}
      <p>Start with the basics. You can add images, pricing and stock after creating the draft.</p>
      <DraftForm />
    </div></ManageDialog>
    <ManageProductGrid categories={Object.entries(categoryLabels).map(([value, label]) => ({ value, label }))}
      products={drafts.map((draft) => {
          const product = products.find((item) => item.artwork_id === draft.id);
          const publication = publications.find((item) => item.artwork_id === draft.id);
          return {
            key: `${draft.id}:${draft.revision}`,
            title: draft.title,
            category: draft.category,
            categoryLabel: categoryLabels[draft.category],
            content: <article className="manage-product">
            <div className={`manage-product-cover manage-product-cover-${draft.category}`}>
              {uploadConfig && previewsEnabled
                ? <ArtworkThumbnail draftId={draft.id} title={draft.title} projectUrl={uploadConfig.projectUrl} publishableKey={uploadConfig.publishableKey} />
                : <><span>{categoryLabels[draft.category]}</span><small>Image preview not enabled</small></>}
            </div>
            <p className="gallery-eyebrow">{publishingEnabled ? (publication ? "PUBLISHED" : "DRAFT") : "PRIVATE EDITOR"} / {categoryLabels[draft.category].toUpperCase()}</p>
            <h2>{draft.title}</h2>
            <p>{draft.category === "print" ? "Print editions" : product ? `£${formatPounds(product.price_pence)} / ${product.quantity} in stock` : "Price and stock not set"}</p>
            <ManageDialog button="MANAGE PRODUCT" title={draft.title}>
              <div className="inventory-list manage-dialog-forms">
                {message && <p className="account-notice" role="status">{message}</p>}
                <DraftForm draft={draft} />
                {draft.category !== "print" && <ProductForm key={product?.revision ?? 0} draft={draft} product={product} />}
                {draft.category === "print" && <>
                  <p>Framed and unframed prints share stock. Limited-edition numbers will be assigned manually once order management is available.</p>
                  {(["standard", "collector"] as const).map((kind) => {
                    const edition = editions.find((item) => item.artwork_id === draft.id && item.edition === kind);
                    return <EditionForm key={`${kind}:${edition?.revision ?? 0}`} draft={draft} kind={kind} edition={edition} />;
                  })}
                </>}
                {draft.category !== "print" && editions.some((item) => item.artwork_id === draft.id) &&
                  <p>Previously saved print editions are retained if you change this product back to a print.</p>}
                {draft.category === "print" && product &&
                  <p>Previously saved single-product price and stock are retained if you change this product back.</p>}
                {testStockEnabled && publication && <TestStockForms publication={publication} stocks={testStock} />}
                {commerceStockEnabled && publication && <CommerceStockForms publication={publication} stocks={commerceStock} />}
                {uploadConfig && <ArtworkOriginals draftId={draft.id} projectUrl={uploadConfig.projectUrl} publishableKey={uploadConfig.publishableKey} previewsEnabled={previewsEnabled} />}
                {publishingEnabled && <>
                  <form action={publishArtwork} aria-label={`Publish ${draft.title}`}>
                    <h3>{publication ? "Publish updates" : "Publish product"}</h3>
                    <p>The first two uploaded originals will be processed for the public gallery. Set a price and stock first. Saved edits stay private until you publish again.</p>
                    <input type="hidden" name="id" value={draft.id} />
                    <input type="hidden" name="revision" value={draft.revision} />
                    <input type="hidden" name="publicationId" value={publication?.publication_id ?? ""} />
                    <input type="hidden" name="productRevision" value={product?.revision ?? 0} />
                    <input type="hidden" name="standardRevision" value={editions.find((item) => item.artwork_id === draft.id && item.edition === "standard")?.revision ?? 0} />
                    <input type="hidden" name="collectorRevision" value={editions.find((item) => item.artwork_id === draft.id && item.edition === "collector")?.revision ?? 0} />
                    <label className="shipping-enabled"><input type="checkbox" name="confirm" value="yes" required /> I want to publish this product and its images.</label>
                    <button className="account-button" type="submit">{publication ? "PUBLISH UPDATES" : "PUBLISH PRODUCT"}</button>
                  </form>
                  {publication && <form action={unpublishArtwork} aria-label={`Unpublish ${draft.title}`}>
                    <input type="hidden" name="id" value={draft.id} />
                    <input type="hidden" name="publicationId" value={publication.publication_id} />
                    <label className="shipping-enabled"><input type="checkbox" name="confirm" value="yes" required /> Remove this product from the public gallery.</label>
                    <button className="account-button" type="submit">UNPUBLISH PRODUCT</button>
                  </form>}
                </>}
                <form action={duplicateArtworkDraft} aria-label={`Duplicate saved details for ${draft.title}`}>
                  <input type="hidden" name="id" value={draft.id} />
                  <input type="hidden" name="revision" value={draft.revision} />
                  <p>Copy saved details into a new draft. Images, pricing and stock are not copied.</p>
                  <button className="account-button" type="submit">DUPLICATE SAVED DETAILS</button>
                </form>
              </div>
            </ManageDialog>
          </article>,
          };
        })} />
  </section></ManageShell>;
}
