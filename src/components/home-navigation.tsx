"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { divisions, type Division } from "@/lib/divisions";

export function HomeNavigation() {
  const router = useRouter();
  const [leaving, setLeaving] = useState<Division | null>(null);
  const busy = useRef(false);
  const navigationTimer = useRef<number | null>(null);
  const recoveryTimer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (navigationTimer.current !== null) window.clearTimeout(navigationTimer.current);
      if (recoveryTimer.current !== null) window.clearTimeout(recoveryTimer.current);
    };
  }, []);

  function navigate(division: Division) {
    busy.current = true;
    setLeaving(division);
    navigationTimer.current = window.setTimeout(() => {
      router.push(`/${division.id}`);
      recoveryTimer.current = window.setTimeout(() => {
        console.warn("The division page did not open. Please try again.");
        busy.current = false;
        setLeaving(null);
      }, 5000);
    }, 650);
  }

  return (
    <>
      <nav className="home-divisions" aria-label="Choose a division" aria-busy={!!leaving}>
        {divisions.map((division) => (
          <Link
            className={`home-link home-link-${division.id}`}
            href={`/${division.id}`}
            key={division.id}
            onNavigate={(event) => {
              if (busy.current) {
                event.preventDefault();
                return;
              }
              if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
              event.preventDefault();
              navigate(division);
            }}
          >
            <span>{division.name}</span>
          </Link>
        ))}
      </nav>
      {leaving && (
        <div className={`home-transition home-link-${leaving.id}`} aria-hidden="true">
          <span className="transition-ring" />
          <span className="transition-name">{leaving.name}</span>
        </div>
      )}
    </>
  );
}
