"use client";

import { useEffect } from "react";

const storageKey = "archiv-theme";

function systemTheme() {
  return window.matchMedia("(prefers-color-scheme: light)").matches
    ? "light"
    : "dark";
}

function savedTheme() {
  try {
    const value = window.localStorage.getItem(storageKey);
    return value === "light" || value === "dark" ? value : null;
  } catch (error) {
    console.warn("Unable to read the saved theme preference.", error);
    return null;
  }
}

export function ThemeToggle() {
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: light)");
    const onSystemChange = () => {
      if (!savedTheme()) document.documentElement.dataset.theme = systemTheme();
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === storageKey || event.key === null) {
        document.documentElement.dataset.theme = savedTheme() ?? systemTheme();
      }
    };
    media.addEventListener("change", onSystemChange);
    window.addEventListener("storage", onStorage);
    return () => {
      media.removeEventListener("change", onSystemChange);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  function toggleTheme() {
    const theme =
      document.documentElement.dataset.theme === "light" ? "dark" : "light";
    document.documentElement.dataset.theme = theme;
    try {
      window.localStorage.setItem(storageKey, theme);
    } catch (error) {
      console.warn("Unable to save the theme preference.", error);
    }
  }

  return (
    <button className="theme-toggle" onClick={toggleTheme} type="button">
      <span className="theme-icon" aria-hidden="true" />
      <span className="theme-to-light">Light mode</span>
      <span className="theme-to-dark">Dark mode</span>
    </button>
  );
}
