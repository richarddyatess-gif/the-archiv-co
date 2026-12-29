import Link from "next/link";
import { divisions, type Division } from "@/lib/divisions";
import { SiteHeader } from "./site-header";

export function DivisionPage({ division }: { division: Division }) {
  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <SiteHeader activeDivision={division.id} />
      <main id="main" className={`division-page division-${division.id}`}>
        <section className="division-hero">
          <div className="division-art" aria-hidden="true">
            <span /><span /><span />
          </div>
          <div className="division-hero-copy">
            <p className="division-label">THE ARCHIV CO. / {division.category}</p>
            <h1>
              {division.name}
              <span className="division-title-reversed" aria-hidden="true">{division.name}</span>
            </h1>
          </div>
        </section>
        <section className="division-description">
          <p className="eyebrow">THE CREATIVE WORLD / {division.number}</p>
          <div>
            <p className="division-description-text">{division.introduction}</p>
            <p className="division-placeholder">Abstract visual placeholder. Original work coming soon.</p>
          </div>
        </section>
        <section className="division-next">
          <p className="eyebrow">A PART OF THE ARCHIV CO.</p>
          <div>
            <h2>{division.summary}</h2>
            <p>{division.details}</p>
            <p className="coming-soon">
              This space is taking shape. More to explore soon.
            </p>
          </div>
        </section>
        <section className="other-divisions" aria-labelledby="other-heading">
          <h2 className="eyebrow" id="other-heading">EXPLORE THE COMPANY</h2>
          <div className="other-links">
            {divisions.filter((item) => item.id !== division.id).map((item) => (
              <Link key={item.id} href={`/${item.id}`}>
                <span>{item.name}</span>
                <span aria-hidden="true">&rarr;</span>
              </Link>
            ))}
          </div>
        </section>
      </main>
      <footer className="site-footer">
        <span>THE ARCHIV CO.</span>
        <span>AN INDEPENDENT CREATIVE COMPANY.</span>
      </footer>
    </>
  );
}
