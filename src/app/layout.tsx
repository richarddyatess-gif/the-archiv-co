import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "THE ARCHIV CO. | An Independent Creative Company",
    template: "%s | THE ARCHIV CO.",
  },
  description:
    "An independent creative company bringing together art prints, bespoke artwork and considered design.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){var t;try{t=localStorage.getItem("archiv-theme")}catch(e){console.warn("Could not read the theme preference.",e)}document.documentElement.dataset.theme=t==="dark"||t==="light"?t:(window.matchMedia("(prefers-color-scheme: light)").matches?"light":"dark")})()`,
          }}
        />
        {children}
      </body>
    </html>
  );
}
