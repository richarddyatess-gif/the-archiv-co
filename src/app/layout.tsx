import type { Metadata } from "next";
import "./globals.css";
import "./gallery.css";

export const metadata: Metadata = {
  title: {
    default: "THE ARCHIV CO. | Contemporary Art",
    template: "%s | THE ARCHIV CO.",
  },
  description:
    "An independent archive of contemporary visual art.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
