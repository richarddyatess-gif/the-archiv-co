import type { Metadata } from "next";
import { z } from "zod";
import Link from "next/link";
import { ManageShell } from "@/components/manage-shell";
import { requireBusinessAdministrator } from "@/lib/auth/admin";
import { getInvitationEmailConfig, invitationsEnabled } from "@/lib/affiliate/config";
import { formatInvitationExpiry } from "@/lib/affiliate/email";
import { inventoryManagementEnabled } from "@/lib/inventory/config";
import { shippingManagementEnabled } from "@/lib/shipping/config";
import { nativeArtworkDraftsEnabled } from "@/lib/artwork/config";
import { stripeTestCheckoutEnabled, stripeTestConnectionEnabled } from "@/lib/checkout/stripe-config";
import { inviteAffiliate, revokeInvitation } from "./actions";
import { checkStripeTestConnection } from "./stripe-actions";

export const metadata: Metadata = { title: "Business administration", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const notices: Record<string, string> = {
  "invalid-email": "Enter a valid email address.",
  "already-partner": "This account is already an affiliate partner.",
  "delivery-unknown": "Email delivery could not be confirmed. Retry using the same address.",
  "delivery-accepted": "The email provider accepted the invitation for delivery.",
  "invalid-invitation": "This invitation cannot be revoked.",
  revoked: "The invitation has been revoked.",
  "stripe-connected": "Stripe sandbox connection verified. Payments are not enabled.",
  "stripe-key-missing": "Add a Stripe test key to the local configuration before checking the connection.",
  "stripe-connection-error": "The Stripe sandbox connection could not be verified. Check the test key and its permissions.",
  "signout-error": "Sign-out failed. Please try again.",
  "password-updated": "Your password has been updated.",
};

export default async function BusinessAdminPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const client = await requireBusinessAdministrator();
  const enabled = invitationsEnabled();
  const delivery = getInvitationEmailConfig();
  const { notice } = await searchParams;
  const message = typeof notice === "string" && Object.hasOwn(notices, notice) ? notices[notice] : undefined;
  const invitationListSchema = z.array(z.object({
    invitation_id: z.string().uuid(),
    recipient_email: z.string().email(),
    expires_at: z.string().datetime({ offset: true }),
    status: z.enum(["pending", "accepted", "revoked", "expired"]),
  }));
  let invitations: z.infer<typeof invitationListSchema> = [];
  if (enabled) {
    const { data, error } = await client.rpc("list_affiliate_invitations");
    if (error) throw new Error("Unable to load affiliate invitations.");
    invitations = invitationListSchema.parse(data);
  }
  return <ManageShell active="/manage"><section className="gallery-section gallery-account">
    <p className="gallery-eyebrow">THE ARCHIV CO. / BUSINESS ADMINISTRATION</p>
    <h1>Business <em>administration.</em></h1>
    {message && <p className="account-notice" role="status">{message}</p>}
    {nativeArtworkDraftsEnabled() && <p><Link className="account-text-link" href="/manage/artwork">Manage products and artwork</Link></p>}
    {inventoryManagementEnabled() && <p><Link className="account-text-link" href="/manage/inventory">Manage artwork inventory</Link></p>}
    {shippingManagementEnabled() && <p><Link className="account-text-link" href="/manage/shipping">Manage shipping settings</Link></p>}
    {stripeTestCheckoutEnabled() && <p><Link className="account-text-link" href="/manage/test-orders">View sandbox orders</Link></p>}
    {stripeTestConnectionEnabled() && <section>
      <h2>Stripe sandbox</h2>
      <p>Local test connection only. No payment is taken and checkout is not connected yet.</p>
      <form action={checkStripeTestConnection}><button className="account-button" type="submit">CHECK TEST CONNECTION</button></form>
    </section>}
    <h2>Affiliate invitations</h2>
    <p>Invite a partner by email. Invitations expire seven days after they are created.</p>
    <p>Referral codes, sales tracking and commission management are not available yet.</p>
    {enabled && delivery ? <div className="account-forms"><form action={inviteAffiliate}>
      <label>Partner email <input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
      <button className="account-button" type="submit">SEND INVITATION</button>
    </form></div> : <p>Affiliate invitations are not enabled and configured. See the development guide for setup.</p>}
    {enabled && <div className="affiliate-invitations">
      <h2>Recent invitations</h2>
      <p>Showing up to 100 recent invitations. Pending means awaiting acceptance, not proof of delivery. To retry an unconfirmed delivery, enter the same email above; the provider may deduplicate retries for 24 hours.</p>
      {invitations.length === 0 ? <p>No invitations yet.</p> : <ul>
        {invitations.map((invitation) => <li key={invitation.invitation_id}>
          <div>
            <strong>{invitation.recipient_email}</strong>
            <p>{invitation.status.toUpperCase()} / EXPIRES {formatInvitationExpiry(invitation.expires_at)}</p>
          </div>
          {invitation.status === "pending" && <form action={revokeInvitation}>
            <input type="hidden" name="invitationId" value={invitation.invitation_id} />
            <button className="account-button" type="submit">REVOKE</button>
          </form>}
        </li>)}
      </ul>}
    </div>}
  </section></ManageShell>;
}
