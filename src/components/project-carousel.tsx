"use client";

import { useRef } from "react";
import Link from "next/link";
import type { DesignProjectSummary } from "@/sanity/content";
import { PortfolioImage } from "./portfolio-image";

export function ProjectCarousel({ projects }: { projects: DesignProjectSummary[] }) {
  const track = useRef<HTMLDivElement>(null);

  function move(direction: number) {
    const container = track.current;
    const card = container?.querySelector<HTMLElement>(".carousel-card");
    if (!container || !card) return;
    container.scrollBy({
      left: direction * (card.offsetWidth + 24),
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  }

  return (
    <div className="project-carousel">
      <div className="carousel-controls">
        <p className="eyebrow">SWIPE OR SCROLL TO EXPLORE</p>
        <div>
          <button type="button" onClick={() => move(-1)} aria-label="Previous projects">←</button>
          <button type="button" onClick={() => move(1)} aria-label="Next projects">→</button>
        </div>
      </div>
      <div className="carousel-track" ref={track} tabIndex={0} role="region" aria-label="Design projects">
        {projects.map((project) => (
          <article className="carousel-card" key={project._id}>
            <Link href={`/designs/projects/${encodeURIComponent(project.slug)}`}>
              <div className="carousel-image"><PortfolioImage image={project.image} sizes="(max-width: 700px) 85vw, 45vw" /></div>
              <div className="project-caption">
                <h3>{project.title}</h3>
                <span>{project.industry || "LOGO & IDENTITY"} <span aria-hidden="true">↗</span></span>
              </div>
            </Link>
          </article>
        ))}
      </div>
    </div>
  );
}
