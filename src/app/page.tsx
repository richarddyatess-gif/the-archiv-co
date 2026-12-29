import Link from "next/link";
import { SparkleBackground } from "@/components/sparkle-background";
import { divisions } from "@/lib/divisions";

export default function Home() {
  return (
    <main id="main" className="home">
      <SparkleBackground />
      <h1 className="visually-hidden">THE ARCHIV CO.</h1>
      <nav className="home-divisions" aria-label="Choose a division">
        {divisions.map((division) => (
          <Link
            className={`home-link home-link-${division.id}`}
            href={`/${division.id}`}
            key={division.id}
          >
            {division.name}
          </Link>
        ))}
      </nav>
    </main>
  );
}
