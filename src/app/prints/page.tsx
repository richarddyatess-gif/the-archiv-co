import type { Metadata } from "next";
import { DivisionPage } from "@/components/division-page";
import { Reveal } from "@/components/reveal";
import { divisions } from "@/lib/divisions";

export const metadata: Metadata = {
  title: "PRINTS",
  description: "Original art prints and collections from THE ARCHIV CO.",
};

const collections = ["Turquoise Time Capsule", "Cobbled Colours", "Golden Horizon"];

export default function PrintsPage() {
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
            <p>Three collections, each with a story to tell. Artwork and details are coming soon.</p>
          </div>
        </Reveal>
        <div className="collection-grid">
          {collections.map((collection, index) => (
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
      </section>

      <section className="print-process content-section" id="print-enquiries">
        <Reveal className="process-heading">
          <p className="eyebrow">THE DETAILS / HOW TO BUY</p>
          <h2>A more<br /><em>personal</em> way.</h2>
        </Reveal>
        <div className="process-copy">
          <p>Once the collection launches, choose your artwork and preferred options, then enquire. Each order will be confirmed personally, with a payment link sent separately.</p>
          <p className="fine-print">Enquiries are not open on this site yet. There is no automated checkout.</p>
        </div>
      </section>
    </DivisionPage>
  );
}
