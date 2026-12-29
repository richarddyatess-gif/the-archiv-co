"use client";

import { useSyncExternalStore } from "react";

const storageKey = "archiv-theme";

function getTheme() {
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

function subscribe(callback: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key !== storageKey && event.key !== null) return;
    document.documentElement.dataset.theme =
      event.newValue === "light" || event.newValue === "dark"
        ? event.newValue
        : window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
    callback();
  }

  window.addEventListener("archiv-theme-change", callback);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener("archiv-theme-change", callback);
    window.removeEventListener("storage", onStorage);
  };
}

export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribe, getTheme, () => "dark");

  function toggleTheme() {
    const next = getTheme() === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(storageKey, next);
    } catch (error) {
      console.warn("Could not save the theme preference.", error);
    }
    window.dispatchEvent(new Event("archiv-theme-change"));
  }

  return (
    <button className="theme-toggle" type="button" onClick={toggleTheme}>
      <span aria-hidden="true">{theme === "dark" ? "☼" : "☾"}</span>
      {theme === "dark" ? "Light mode" : "Dark mode"}
    </button>
  );
}
