import Link from "next/link";
import { divisions, type Division } from "@/lib/divisions";
import { SiteHeader } from "./site-header";

export function DivisionPage({ division }: { division: Division }) {
  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <SiteHeader />
      <main id="main" className={`division-page division-${division.id}`}>
        <div className="division-intro">
          <div className="division-topline">
            <Link href="/" className="back-link">
              <span aria-hidden="true">&larr;</span> All divisions
            </Link>
            <span>{division.number} / 03</span>
          </div>
          <p className="eyebrow">{division.category}</p>
          <h1>{division.name}</h1>
          <div className="division-intro-bottom">
            <p>{division.introduction}</p>
            <span className="division-mark" aria-hidden="true" />
          </div>
        </div>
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
