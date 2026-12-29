import Link from "next/link";
import { notFound } from "next/navigation";
import { DivisionPage } from "@/components/division-page";
import { PortfolioImage } from "@/components/portfolio-image";
import { divisions } from "@/lib/divisions";
import { getDesignProject } from "@/sanity/content";

export default async function DesignProjectPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const project = await getDesignProject(slug);
  if (!project) notFound();

  return (
    <DivisionPage division={divisions[2]}>
      <article className="case-study content-section">
        <Link className="text-link" href="/designs#selected-work">← ALL PROJECTS</Link>
        <p className="eyebrow case-kicker">{project.industry || "LOGO & IDENTITY"}{project.client && ` / ${project.client}`}</p>
        <h1>{project.title}</h1>
        {project.summary && <p className="case-summary">{project.summary}</p>}
        <div className="case-cover"><PortfolioImage image={project.image} sizes="100vw" /></div>
        {project.brief && <section className="case-copy"><h2 className="eyebrow">THE BRIEF</h2><p>{project.brief}</p></section>}
        {project.approach && <section className="case-copy"><h2 className="eyebrow">THE THINKING</h2><p>{project.approach}</p></section>}
        <div className="case-images">
          {project.images.map((image) => <div key={image._key}><PortfolioImage image={image} sizes="(max-width: 700px) 100vw, 50vw" /></div>)}
        </div>
      </article>
    </DivisionPage>
  );
}
