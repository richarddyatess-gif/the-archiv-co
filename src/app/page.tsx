import Link from "next/link";
import { divisions } from "@/lib/divisions";

export default function Home() {
  return (
    <main id="main">
      <section className="home-intro" aria-labelledby="home-heading">
        <div className="intro-topline">
          <p className="eyebrow">INDEPENDENT BY NATURE. CREATIVE BY DESIGN.</p>
          <span className="intro-index">EST. WITH INTENTION</span>
        </div>
        <h1 id="home-heading">THE ARCHIV CO<span>.</span></h1>
        <div className="intro-bottom">
          <p>AN INDEPENDENT<br />CREATIVE COMPANY.</p>
          <p>Three creative worlds.<br />One shared point of view.</p>
        </div>
      </section>

      <section className="explore" aria-labelledby="explore-heading">
        <div className="section-heading">
          <h2 id="explore-heading">Find your way in.</h2>
          <p>ART, IDEAS AND EVERYTHING IN BETWEEN.</p>
        </div>
        <div className="division-grid">
          {divisions.map((division) => (
            <Link
              className={`division-card card-${division.id}`}
              href={`/${division.id}`}
              key={division.id}
            >
              <div className="card-heading">
                <div className="card-top">
                  <span>{division.number} / 03</span>
                  <span>{division.category}</span>
                </div>
                <span className="card-name">{division.name}</span>
              </div>
              <div className="card-art" aria-hidden="true">
                <span />
                <span />
                <span />
              </div>
              <div className="card-description">
                <span>{division.summary}</span>
                <span className="card-arrow" aria-hidden="true">&rarr;</span>
              </div>
            </Link>
          ))}
        </div>
      </section>
      <section className="home-note">
        <p className="eyebrow">ONE COMPANY. MANY WAYS TO CREATE.</p>
        <p>Made with purpose.<br /><em>Made to mean something.</em></p>
      </section>
    </main>
  );
}
