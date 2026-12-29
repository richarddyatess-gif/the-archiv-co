import type { Metadata } from "next";
import { DivisionPage } from "@/components/division-page";
import { Reveal } from "@/components/reveal";
import { PortfolioImage } from "@/components/portfolio-image";
import { divisions } from "@/lib/divisions";
import { getPrints } from "@/sanity/content";

export const metadata: Metadata = {
  title: "PRINTS",
  description: "Original art prints and collections from THE ARCHIV CO.",
};

const collections = ["Turquoise Time Capsule", "Cobbled Colours", "Golden Horizon"];

export default async function PrintsPage() {
  const content = await getPrints();
  const publishedCollections = content?.collections;

  return (
    <DivisionPage division={divisions[0]}>
      <section className="prints-hero">
        <div className="prints-hero-copy">
          <p className="section-kicker"><span>01 / THE PRINT SHOP</span><span>THE ARCHIV CO.</span></p>
          <h1>ART TO<br /><em>LIVE WITH.</em></h1>
          <p>Original artwork and considered prints, made to bring colour and feeling into your space.</p>
          <div className="hero-actions">
            <a className="accent-button" href="#collections">EXPLORE COLLECTIONS <span aria-hidden="true">↗</span></a>
            <a className="text-link" href="#print-enquiries">HOW TO BUY <span aria-hidden="true">↗</span></a>
          </div>
        </div>
        <div className="print-hero-art" aria-hidden="true">
          <div className="print-frame"><span>THE<br />ARCHIV<br />CO.</span><small>ARTWORK / COMING SOON</small></div>
          <span className="print-hero-caption">A SPACE FOR ORIGINAL WORK <span>01 — 03</span></span>
        </div>
      </section>

      <section className="content-section prints-collections" id="collections">
        <Reveal>
          <div className="section-heading">
            <div><p className="eyebrow">THE PRINT SHOP / COLLECTIONS</p><h2>Find your<br /><em>kind of colour.</em></h2></div>
            <p>Collections, each with a story to tell.</p>
          </div>
        </Reveal>
        <div className="collection-grid">
          {publishedCollections ? publishedCollections.map((collection, index) => (
            <Reveal key={collection._id}>
              <article className="collection-card">
                <div className={`collection-art collection-art-${(index % 3) + 1}`}>
                  {collection.image
                    ? <PortfolioImage image={collection.image} sizes="(max-width: 700px) 90vw, 33vw" />
                    : <span className="collection-frame" aria-hidden="true"><span>COLLECTION</span></span>}
                </div>
                <div className="collection-copy">
                  <p className="eyebrow">THE ARCHIV CO. / COLLECTION</p>
                  <h3>{collection.title}</h3>
                  {collection.description && <p>{collection.description}</p>}
                </div>
              </article>
            </Reveal>
          )) : collections.map((collection, index) => (
            <Reveal key={collection}>
              <article className="collection-card">
                <div className={`collection-art collection-art-${index + 1}`} aria-hidden="true">
                  <span className="collection-frame"><span>ARTWORK<br />COMING SOON</span></span>
                  <span className="collection-index">0{index + 1} / 03</span>
                </div>
                <div className="collection-copy">
                  <p className="eyebrow">THE ARCHIV CO. / COLLECTION 0{index + 1}</p>
                  <h3>{collection}</h3>
                  <p>Artwork, editions and pricing coming soon.</p>
                </div>
              </article>
            </Reveal>
          ))}
        </div>
        {publishedCollections && publishedCollections.length === 0 && <p className="fine-print">Collections are coming soon.</p>}
      </section>

      {content && content.artwork.length > 0 && (
        <section className="content-section artwork-section" id="artwork">
          <div className="section-heading">
            <div><p className="eyebrow">THE PRINT SHOP / ORIGINAL WORK</p><h2>Explore<br /><em>the prints.</em></h2></div>
            <p>Original artwork and print details from THE ARCHIV CO.</p>
          </div>
          <div className="collection-grid">
            {content.artwork.map((artwork) => (
              <Reveal key={artwork._id}>
                <article className="collection-card">
                  <div className="collection-art"><PortfolioImage image={artwork.image} sizes="(max-width: 700px) 90vw, 33vw" /></div>
                  <div className="collection-copy">
                    {artwork.collection && <p className="eyebrow">{artwork.collection}</p>}
                    <h3>{artwork.title}</h3>
                    {artwork.description && <p>{artwork.description}</p>}
                    {artwork.options && <p>{artwork.options}</p>}
                    {artwork.price && <p className="artwork-price">{artwork.price}</p>}
                  </div>
                </article>
              </Reveal>
            ))}
          </div>
        </section>
      )}

      <section className="print-process content-section" id="print-enquiries">
        <Reveal className="process-heading">
          <p className="eyebrow">THE DETAILS / HOW TO BUY</p>
          <h2>A more<br /><em>personal</em> way.</h2>
        </Reveal>
        <div className="process-copy">
          <p>{content?.artwork.length ? "Choose your artwork and preferred options. Once enquiries open, each order will be confirmed personally, with a payment link sent separately." : "Once the collection launches, choose your artwork and preferred options, then enquire. Each order will be confirmed personally, with a payment link sent separately."}</p>
          <p className="fine-print">Enquiries are not open on this site yet. There is no automated checkout.</p>
        </div>
      </section>
    </DivisionPage>
  );
}
