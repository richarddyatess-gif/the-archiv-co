import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { GalleryShell } from "@/components/gallery-shell";
import { getAuthConfig } from "@/lib/auth/config";
import { createAuthClient } from "@/lib/auth/server";
import { getCurrentUser } from "@/lib/auth/user";
import { formatInvitationExpiry } from "@/lib/affiliate/email";
import { invitationsEnabled } from "@/lib/affiliate/config";
import { acceptInvitation } from "./actions";

export const metadata: Metadata = { title: "Affiliate invitation", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const invitationSchema = z.object({
  invitation_id: z.string().uuid(),
  expires_at: z.string().datetime({ offset: true }),
  status: z.enum(["pending", "accepted", "unavailable"]),
});

export default async function AffiliateInvitationPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success || !getAuthConfig() || !invitationsEnabled()) notFound();
  const user = await getCurrentUser();
  const { notice } = await searchParams;

  let status: "pending" | "accepted" | "unavailable" | "sign-in" = "sign-in";
  let expiry: string | null = null;
  if (user) {
    const client = await createAuthClient();
    const { data, error } = await client.rpc("get_affiliate_invitation", { p_invitation_id: id });
    if (error) throw new Error("Unable to check affiliate invitation.");
    const invitations = z.array(invitationSchema).max(1).parse(data);
    status = invitations[0]?.status ?? "unavailable";
    if (invitations[0]) expiry = formatInvitationExpiry(invitations[0].expires_at);
  }
  if (notice === "unavailable") status = "unavailable";

  return <GalleryShell><section className="gallery-section gallery-account">
    <p className="gallery-eyebrow">THE ARCHIV CO. / PARTNERS</p>
    <h1>Your <em>invitation.</em></h1>
    {status === "sign-in" ? <>
      <p>Sign in or create an account using the email address that received this invitation. Confirm your email, then open the invitation link again.</p>
      <Link className="gallery-link" href="/account">GO TO YOUR ACCOUNT <span aria-hidden="true">↗</span></Link>
    </> : status === "pending" ? <>
      <p>You have been invited to join THE ARCHIV CO. as an affiliate partner. This invitation expires at {expiry}.</p>
      <p>Referral codes, sales tracking and commissions are not available yet.</p>
      <form action={acceptInvitation}>
        <input type="hidden" name="invitationId" value={id} />
        <button className="account-button" type="submit">ACCEPT INVITATION</button>
      </form>
    </> : status === "accepted" ? <>
      <p>Your affiliate access is active. Referral codes, sales tracking and commissions are not available yet.</p>
    </> : <>
      <p>This invitation is unavailable. Check that you are signed in with the confirmed email address that received it, or contact the sender.</p>
      <Link className="gallery-link" href="/account">GO TO YOUR ACCOUNT <span aria-hidden="true">↗</span></Link>
    </>}
  </section></GalleryShell>;
}
