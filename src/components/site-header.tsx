import Image from "next/image";
import Link from "next/link";
import { divisions } from "@/lib/divisions";
import { ThemeToggle } from "./theme-toggle";

export function SiteHeader({ activeDivision }: { activeDivision: string }) {
  return (
    <header className="site-header">
      <Link className="brand-link" href="/" aria-label="THE ARCHIV CO. home">
        <Image
          src="/brand/the-archiv-co-white.png"
          alt=""
          width={612}
          height={214}
          priority
        />
      </Link>
      <nav className="site-nav" aria-label="Divisions">
        {divisions.map((division) => (
          <Link
            key={division.id}
            href={`/${division.id}`}
            aria-current={division.id === activeDivision ? "page" : undefined}
          >
            {division.name}
          </Link>
        ))}
      </nav>
      <ThemeToggle />
    </header>
  );
}
