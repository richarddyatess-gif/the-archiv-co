import type { Metadata } from "next";
import { DivisionPage } from "@/components/division-page";
import { Reveal } from "@/components/reveal";
import { PortfolioImage } from "@/components/portfolio-image";
import { divisions } from "@/lib/divisions";
import { getPhotographs } from "@/sanity/content";

export const metadata: Metadata = {
  title: "STUDIOS",
  description: "Photography and visual stories from THE ARCHIV CO. STUDIOS.",
};

export default async function StudiosPage() {
  const photographs = await getPhotographs();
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
            <p>{photographs?.length ? "A space for visual stories and the details in between." : "A space for visual stories. Original photography will be added here soon."}</p>
          </div>
        </Reveal>
        {photographs && photographs.length > 0 ? (
          <div className="photo-wall">
            {photographs.map((photo) => (
              <Reveal key={photo._id}>
                <figure>
                  <div className="photo-wall-image"><PortfolioImage image={photo.image} sizes="(max-width: 700px) 46vw, 33vw" /></div>
                  <figcaption><span>{photo.title}</span>{photo.caption && <span>{photo.caption}</span>}</figcaption>
                </figure>
              </Reveal>
            ))}
          </div>
        ) : <div className="contact-sheet">
          {[1, 2, 3, 4].map((number) => (
            <Reveal key={number} className={`contact-item contact-item-${number}`}>
              <figure>
                <div className="photo-placeholder" aria-hidden="true"><span>+</span><span>FRAME 0{number}</span></div>
                <figcaption><span>0{number} / PHOTOGRAPHY</span><span>COMING SOON</span></figcaption>
              </figure>
            </Reveal>
          ))}
        </div>}
      </section>

      <section className="studios-note content-section">
        <p className="eyebrow">BEHIND THE LENS</p>
        <Reveal><p>Some things deserve<br /><em>a second look.</em></p></Reveal>
        <span>THE ARCHIV CO. / STUDIOS</span>
      </section>
    </DivisionPage>
  );
}
