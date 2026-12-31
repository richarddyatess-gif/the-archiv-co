import { z } from "zod";

export function formatInvitationExpiry(value: string) {
  return new Date(value).toISOString().replace("T", " ").replace(/\.\d{3}Z$/, " UTC");
}

export async function sendAffiliateInvitation(options: {
  key: string;
  sender: string;
  email: string;
  invitationId: string;
  expiresAt: string;
  siteUrl: string;
  projectUrl: string;
}) {
  const link = new URL(`/affiliate/invitation/${options.invitationId}`, options.siteUrl).href;
  const logo = new URL("/storage/v1/object/public/brand-assets/archiv-logo.png", options.projectUrl).href;
  const expiry = formatInvitationExpiry(options.expiresAt);
  const text = `You've been invited to join THE ARCHIV CO. as an affiliate partner.\n\nThis invitation expires at ${expiry}. Sign in or create an account using the email address that received this invitation, then open the link again to accept it:\n\n${link}\n\nCommission tracking is not available yet.`;
  const html = `<!doctype html><html lang="en"><body style="margin:0;padding:0;background:#e8e4da;color:#1b1b19;font-family:Arial,Helvetica,sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;"><tr><td align="center" style="padding:32px 16px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;border-collapse:collapse;background:#f5f3ed;">
    <tr><td style="padding:30px 32px 26px;border-bottom:1px solid #d5d2c9;"><img src="${logo}" alt="THE ARCHIV" width="180" style="display:block;width:180px;max-width:100%;height:auto;border:0;"></td></tr>
    <tr><td style="padding:48px 32px 52px;"><p style="margin:0 0 24px;color:#9b4b37;font-size:11px;font-weight:bold;letter-spacing:2px;line-height:1.5;">THE ARCHIV CO. / PARTNERS</p>
    <h1 style="margin:0 0 24px;font-family:Georgia,'Times New Roman',serif;font-size:38px;font-weight:normal;line-height:1.08;letter-spacing:-1px;">An invitation<br>to the archive.</h1>
    <p style="margin:0 0 24px;color:#52514b;font-size:15px;line-height:1.7;">You&rsquo;ve been invited to join THE ARCHIV CO. as an affiliate partner.</p>
    <p style="margin:0 0 30px;color:#52514b;font-size:15px;line-height:1.7;">This invitation expires at ${expiry}. Sign in or create an account using the email address that received this invitation, then open the link again to accept it.</p>
    <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="#1b1b19"><a href="${link}" style="display:inline-block;padding:17px 24px;color:#fff;font-size:11px;font-weight:bold;letter-spacing:1px;line-height:1.2;text-decoration:none;">VIEW INVITATION &nbsp; &rarr;</a></td></tr></table>
    <p style="margin:32px 0 0;color:#68675f;font-size:12px;line-height:1.7;">Commission tracking is not available yet. If you weren&rsquo;t expecting this invitation, you can ignore this email.</p></td></tr>
    <tr><td style="padding:24px 32px;border-top:1px solid #d5d2c9;color:#68675f;font-size:10px;font-weight:bold;letter-spacing:1px;line-height:1.7;">AN INDEPENDENT ARCHIVE OF CONTEMPORARY VISUAL ART.<br>THE ARCHIV CO.</td></tr>
    </table></td></tr></table></body></html>`;

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${options.key}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `affiliate-invitation/${options.invitationId}`,
    },
    body: JSON.stringify({
      from: `THE ARCHIV CO. <${options.sender}>`,
      to: [options.email],
      subject: "An invitation to THE ARCHIV CO.",
      html,
      text,
    }),
    signal: AbortSignal.timeout(10000),
    cache: "no-store",
  });
  if (!response.ok) {
    console.error("Affiliate invitation email provider rejected the request:", response.status);
    throw new Error("Invitation email delivery was not confirmed.");
  }
  const result: unknown = await response.json();
  if (!z.object({ id: z.string().min(1) }).safeParse(result).success) {
    throw new Error("Invitation email provider returned an invalid response.");
  }
}
