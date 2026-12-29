import Link from "next/link";
import { divisions } from "@/lib/divisions";

export function HomeNavigation() {
  return (
    <nav className="home-divisions" aria-label="Choose a division">
      {divisions.map((division) => (
        <Link
          className={`home-link home-link-${division.id}`}
          href={`/${division.id}`}
          key={division.id}
        >
          <span className="home-link-name">{division.name}</span>
          <svg className="home-link-arrow" viewBox="0 0 32 48" fill="none" aria-hidden="true">
            <path d="M5 5l19 19L5 43" stroke="currentColor" strokeWidth="2.5" />
          </svg>
        </Link>
      ))}
    </nav>
  );
}
