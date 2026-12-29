import type { Metadata } from "next";
import { DivisionPage } from "@/components/division-page";
import { Reveal } from "@/components/reveal";
import { divisions } from "@/lib/divisions";

export const metadata: Metadata = {
  title: "STUDIOS",
  description: "Photography and visual stories from THE ARCHIV CO. STUDIOS.",
};

export default function StudiosPage() {
  return (
    <DivisionPage division={divisions[1]}>
      <section className="studios-hero">
        <div className="studios-hero-top">
          <p className="eyebrow">02 / PHOTOGRAPHY BY THE ARCHIV CO.</p>
          <span className="eyebrow">A DIFFERENT WAY OF SEEING</span>
        </div>
        <div className="studios-title">
          <p>THE WORLD, OBSERVED.</p>
          <h1>STUDIOS<span>.</span></h1>
        </div>
        <div className="studios-hero-bottom">
          <p>Photography as a way of noticing. A space for moments, places and the details in between.</p>
          <a className="text-link" href="#photography">EXPLORE THE GALLERY <span aria-hidden="true">↓</span></a>
        </div>
        <div className="viewfinder" aria-hidden="true"><span /><span /></div>
      </section>

      <section className="photo-section content-section" id="photography">
        <Reveal>
          <div className="photo-heading">
            <div><p className="eyebrow">THE PHOTOGRAPHY GALLERY / 01</p><h2>Look a little<br /><em>closer.</em></h2></div>
            <p>A space for visual stories. Original photography will be added here soon.</p>
          </div>
        </Reveal>
        <div className="contact-sheet">
          {[1, 2, 3, 4].map((number) => (
            <Reveal key={number} className={`contact-item contact-item-${number}`}>
              <figure>
                <div className="photo-placeholder" aria-hidden="true"><span>+</span><span>FRAME 0{number}</span></div>
                <figcaption><span>0{number} / PHOTOGRAPHY</span><span>COMING SOON</span></figcaption>
              </figure>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="studios-note content-section">
        <p className="eyebrow">BEHIND THE LENS</p>
        <Reveal><p>Some things deserve<br /><em>a second look.</em></p></Reveal>
        <span>THE ARCHIV CO. / STUDIOS</span>
      </section>
    </DivisionPage>
  );
}
