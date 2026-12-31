import "server-only";
import { z } from "zod";

export function invitationsEnabled() {
  const value = process.env.AFFILIATE_INVITATIONS_ENABLED;
  if (!value || value === "false") return false;
  if (value === "true") return true;
  throw new Error("AFFILIATE_INVITATIONS_ENABLED must be true or false.");
}

export function getInvitationEmailConfig() {
  const key = process.env.RESEND_API_KEY;
  const sender = process.env.AFFILIATE_SENDER_EMAIL;
  if (!key && !sender) return null;
  if (!key || !sender) throw new Error("Affiliate email configuration is incomplete.");
  if (!key.startsWith("re_") || key.length <= 3 || /\s/.test(key) || !z.string().email().max(254).safeParse(sender).success) {
    throw new Error("Affiliate email configuration is invalid.");
  }
  return { key, sender };
}
