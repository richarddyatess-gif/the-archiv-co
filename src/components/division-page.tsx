import Link from "next/link";
import type { ReactNode } from "react";
import { divisions, type Division } from "@/lib/divisions";
import { SiteHeader } from "./site-header";

export function DivisionPage({ division, children }: { division: Division; children: ReactNode }) {
  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <SiteHeader activeDivision={division.id} />
      <main id="main" className={`division-page division-${division.id}`}>
        {children}
        <section className="other-divisions" aria-labelledby="other-heading">
          <h2 className="eyebrow" id="other-heading">MORE FROM THE ARCHIV CO.</h2>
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
