import type { Metadata } from "next";
import { DivisionPage } from "@/components/division-page";
import { Reveal } from "@/components/reveal";
import { ProjectCarousel } from "@/components/project-carousel";
import { divisions } from "@/lib/divisions";
import { getDesignProjects } from "@/sanity/content";

export const metadata: Metadata = {
  title: "DESIGNS",
  description: "Logo design, visual branding and web design from THE ARCHIV CO. DESIGNS.",
};

export default async function DesignsPage() {
  const projects = await getDesignProjects();
  return (
    <DivisionPage division={divisions[2]}>
      <section className="designs-hero">
        <div className="designs-hero-meta"><p className="eyebrow">03 / INDEPENDENT DESIGN STUDIO</p><span className="eyebrow">LOGOS FIRST. ALWAYS INTENTIONAL.</span></div>
        <h1>DESIGNS<span aria-hidden="true">03</span></h1>
        <div className="designs-hero-bottom">
          <p>Good ideas deserve<br /><em>great identities.</em></p>
          <div><p>Distinctive logos and visual identities for businesses with something to say. From first mark to the wider brand and web.</p><a className="text-link" href="#selected-work">VIEW THE WORK <span aria-hidden="true">↘</span></a></div>
        </div>
        <div className="design-grid" aria-hidden="true"><span>+</span><span>+</span><span>+</span><span>+</span></div>
      </section>

      <section className="design-work content-section" id="selected-work">
        <Reveal>
          <div className="section-heading">
            <div><p className="eyebrow">THE PORTFOLIO / SELECTED WORK</p><h2>More than<br /><em>a mark.</em></h2></div>
            <p>{projects?.length ? "Every identity has a story behind it. Explore the thinking behind the work." : "Every identity has a story behind it. Logo projects and their creative thinking will appear here soon."}</p>
          </div>
        </Reveal>
        {projects && projects.length > 0 ? <ProjectCarousel projects={projects} /> : <><div className="project-grid">
          {[1, 2].map((number) => (
            <Reveal key={number}>
              <article className="project-card">
                <div className={`project-placeholder project-placeholder-${number}`} aria-hidden="true"><span>{number === 1 ? "Aa" : "✳"}</span><small>THE ARCHIV CO. / DESIGN STUDY</small></div>
                <div className="project-caption"><h3>Project coming soon</h3><span>0{number} / LOGO &amp; IDENTITY</span></div>
              </article>
            </Reveal>
          ))}
        </div>
        <p className="fine-print">The graphics above are layout studies, not client logos or finished projects.</p></>}
      </section>

      <section className="design-services content-section">
        <div><p className="eyebrow">WHAT WE DO</p><h2>Built to<br /><em>be remembered.</em></h2></div>
        <div className="service-list">
          <p><span>01</span> Logo design <span aria-hidden="true">+</span></p>
          <p><span>02</span> Visual branding <span aria-hidden="true">+</span></p>
          <p><span>03</span> Web design <span aria-hidden="true">+</span></p>
        </div>
      </section>
    </DivisionPage>
  );
}
