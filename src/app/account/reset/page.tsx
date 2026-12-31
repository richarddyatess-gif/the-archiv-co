import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { GalleryShell } from "@/components/gallery-shell";
import { getAuthConfig } from "@/lib/auth/config";
import { getCurrentUser } from "@/lib/auth/user";
import { updatePassword } from "../actions";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  if (!getAuthConfig()) redirect("/account");
  if (!await getCurrentUser()) redirect("/account?notice=reset-expired");
  const { notice } = await searchParams;
  const message = notice === "invalid" ? "Use matching passwords with 8–72 characters."
    : notice === "error" ? "The password could not be updated. Please try again." : null;
  return <GalleryShell><section className="gallery-section gallery-account">
    <p className="gallery-eyebrow">THE ARCHIV CO. / ACCOUNT</p>
    <h1>Choose a new <em>password.</em></h1>
    {message && <p className="account-notice" role="status">{message}</p>}
    <div className="account-forms"><form action={updatePassword}>
      <label>New password <input name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={72} /></label>
      <label>Confirm password <input name="confirmation" type="password" autoComplete="new-password" required minLength={8} maxLength={72} /></label>
      <button className="account-button" type="submit">UPDATE PASSWORD</button>
    </form></div>
  </section></GalleryShell>;
}
