import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "THE ARCHIV CO. | An Independent Creative Company",
    template: "%s | THE ARCHIV CO.",
  },
  description:
    "An independent creative company bringing together art prints, bespoke artwork and considered design.",
};

const themeScript = `
  try {
    var saved = localStorage.getItem("archiv-theme");
    var theme = saved === "light" || saved === "dark"
      ? saved
      : (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");
    document.documentElement.dataset.theme = theme;
  } catch (error) {
    console.warn("Unable to read the saved theme preference.", error);
    document.documentElement.dataset.theme =
      matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  }
`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <a className="skip-link" href="#main">Skip to content</a>
        <SiteHeader />
        {children}
        <footer className="site-footer">
          <span>THE ARCHIV CO.</span>
          <span>AN INDEPENDENT CREATIVE COMPANY.</span>
        </footer>
      </body>
    </html>
  );
}
