import { HomeNavigation } from "@/components/home-navigation";
import { SparkleBackground } from "@/components/sparkle-background";

export default function Home() {
  return (
    <main id="main" className="home">
      <SparkleBackground />
      <div className="colour-field" aria-hidden="true" />
      <h1 className="visually-hidden">THE ARCHIV CO.</h1>
      <HomeNavigation />
    </main>
  );
}
