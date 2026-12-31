"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireBusinessAdministrator } from "@/lib/auth/admin";
import { getAuthConfig } from "@/lib/auth/config";
import { getInvitationEmailConfig, invitationsEnabled } from "@/lib/affiliate/config";
import { sendAffiliateInvitation } from "@/lib/affiliate/email";

const invitationSchema = z.object({
  invitation_id: z.string().uuid(),
  recipient_email: z.string().email(),
  expires_at: z.string().datetime({ offset: true }),
});

export async function inviteAffiliate(form: FormData) {
  const client = await requireBusinessAdministrator();
  if (!invitationsEnabled()) throw new Error("Affiliate invitations are not enabled.");
  const email = z.string().trim().email().max(254).safeParse(form.get("email"));
  if (!email.success) redirect("/manage?notice=invalid-email");
  const delivery = getInvitationEmailConfig();
  const auth = getAuthConfig();
  if (!delivery || !auth) throw new Error("Affiliate invitation email is not configured.");

  const { data, error } = await client.rpc("create_affiliate_invitation", { p_email: email.data });
  if (error) {
    if (error.code === "23505") redirect("/manage?notice=already-partner");
    console.error("Unable to create affiliate invitation:", error.code);
    throw new Error("Unable to create affiliate invitation.");
  }
  const invitation = z.array(invitationSchema).length(1).parse(data)[0];

  try {
    await sendAffiliateInvitation({
      ...delivery,
      email: invitation.recipient_email,
      invitationId: invitation.invitation_id,
      expiresAt: invitation.expires_at,
      siteUrl: auth.siteUrl,
      projectUrl: auth.projectUrl,
    });
  } catch {
    console.error("Affiliate invitation email delivery could not be confirmed.");
    redirect("/manage?notice=delivery-unknown");
  }
  redirect("/manage?notice=delivery-accepted");
}

export async function revokeInvitation(form: FormData) {
  const client = await requireBusinessAdministrator();
  if (!invitationsEnabled()) throw new Error("Affiliate invitations are not enabled.");
  const id = z.string().uuid().safeParse(form.get("invitationId"));
  if (!id.success) redirect("/manage?notice=invalid-invitation");
  const { error } = await client.rpc("revoke_affiliate_invitation", { p_invitation_id: id.data });
  if (error) {
    if (error.code === "22023") redirect("/manage?notice=invalid-invitation");
    console.error("Unable to revoke affiliate invitation:", error.code);
    throw new Error("Unable to revoke affiliate invitation.");
  }
  redirect("/manage?notice=revoked");
}
