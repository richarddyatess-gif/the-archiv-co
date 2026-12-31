import type { Metadata } from "next";
import { GalleryShell } from "@/components/gallery-shell";

export const metadata: Metadata = { title: "Account" };

export default function AccountPage() {
  return <GalleryShell><section className="gallery-section gallery-about"><p className="gallery-eyebrow">THE ARCHIV CO. / ACCOUNT</p><h1>Coming<br /><em>later.</em></h1><div><p>Customer accounts and the referral programme are not available yet.</p></div></section></GalleryShell>;
}
