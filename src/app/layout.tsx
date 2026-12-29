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
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
