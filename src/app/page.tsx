import { HomeNavigation } from "@/components/home-navigation";
import { SparkleBackground } from "@/components/sparkle-background";
import { ThemeToggle } from "@/components/theme-toggle";
import Image from "next/image";

export default function Home() {
  return (
    <main id="main" className="home">
      <SparkleBackground />
      <h1 className="visually-hidden">THE ARCHIV CO.</h1>
      <div className="home-brand">
        <Image
          src="/brand/the-archiv-co-transparent.png"
          alt=""
          width={612}
          height={214}
          priority
        />
        <p>AN INDEPENDENT<br />CREATIVE COMPANY.</p>
        <ThemeToggle />
      </div>
      <HomeNavigation />
    </main>
  );
}
