import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { GalleryShell } from "@/components/gallery-shell";
import { getAuthConfig } from "@/lib/auth/config";
import { requestPasswordReset } from "../actions";

export const metadata: Metadata = { title: "Reset password", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function ForgotPasswordPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  if (!getAuthConfig()) redirect("/account");
  const { notice } = await searchParams;
  const message = notice === "sent" ? "If an account exists for that address, check your email for a reset link."
    : notice === "invalid" ? "Enter a valid email address."
      : notice === "error" ? "We could not send the reset email. Please try again later." : null;
  return <GalleryShell><section className="gallery-section gallery-account">
    <p className="gallery-eyebrow">THE ARCHIV CO. / ACCOUNT</p>
    <h1>Reset your <em>password.</em></h1>
    {message && <p className="account-notice" role="status">{message}</p>}
    <div className="account-forms"><form action={requestPasswordReset}>
      <label>Email <input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
      <button className="account-button" type="submit">SEND RESET LINK</button>
      <Link className="account-text-link" href="/account">Back to sign in</Link>
    </form></div>
  </section></GalleryShell>;
}
