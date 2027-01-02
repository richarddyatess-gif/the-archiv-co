import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { GalleryShell } from "@/components/gallery-shell";
import { isBusinessAdministrator } from "@/lib/auth/admin";
import { getAuthConfig } from "@/lib/auth/config";
import { createAuthClient } from "@/lib/auth/server";
import { getCurrentUser } from "@/lib/auth/user";
import { signIn, signOut, signUp } from "./actions";

export const metadata: Metadata = { title: "Account", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const notices: Record<string, string> = {
  invalid: "Check your email and password. New passwords must contain 8–72 characters.",
  "signin-error": "Sign-in failed. Check your details and confirm your email before trying again.",
  "signup-error": "We could not create your account. Please try again later.",
  "signout-error": "Sign-out failed. Please try again.",
  "verification-required": "Account registration is unavailable until email verification is configured.",
  "check-email": "If registration is available for that address, check your email for a confirmation link.",
  "confirmation-error": "The confirmation link is invalid or expired. Please try again.",
  confirmed: "Your email has been confirmed.",
  "reset-expired": "Your reset session has expired. Request a new reset link.",
  "password-updated": "Your password has been updated.",
};

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const { notice } = await searchParams;
  const message = typeof notice === "string" && Object.hasOwn(notices, notice) ? notices[notice] : undefined;
  const config = getAuthConfig();
  const user = config ? await getCurrentUser() : null;

  if (user && await isBusinessAdministrator(await createAuthClient(), user.id)) {
    redirect(notice === "password-updated" ? "/manage?notice=password-updated" : "/manage");
  }

  return <GalleryShell><section className="gallery-section gallery-account">
    <p className="gallery-eyebrow">THE ARCHIV CO. / ACCOUNT</p>
    {!config ? <>
      <h1>Coming<br /><em>later.</em></h1>
      <p>Customer accounts and the referral programme are not available yet.</p>
    </> : user ? <>
      <h1>Your <em>account.</em></h1>
      {message && <p className="account-notice" role="status">{message}</p>}
      <p>Signed in as <strong>{user.email}</strong>.</p>
      <p>Order history and the referral programme are not available yet.</p>
      <form action={signOut}><button className="account-button" type="submit">SIGN OUT</button></form>
    </> : <>
      <h1>Your <em>account.</em></h1>
      <p>Sign in or create an account to be part of THE ARCHIV CO.</p>
      {message && <p className="account-notice" role="status">{message}</p>}
      <div className="account-forms">
        <form action={signIn}>
          <h2>Sign in</h2>
          <label>Email <input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
          <label>Password <input name="password" type="password" autoComplete="current-password" required maxLength={72} /></label>
          <button className="account-button" type="submit">SIGN IN</button>
          <Link className="account-text-link" href="/account/forgot">Forgot your password?</Link>
        </form>
        <form action={signUp}>
          <h2>Create an account</h2>
          <label>Email <input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
          <label>Password <input name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={72} /></label>
          <p>Use 8–72 characters. You&apos;ll need to confirm your email.</p>
          <button className="account-button" type="submit">CREATE ACCOUNT</button>
        </form>
      </div>
    </>}
  </section></GalleryShell>;
}
