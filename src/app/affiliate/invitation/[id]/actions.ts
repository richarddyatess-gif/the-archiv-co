"use server";

import { redirect } from "next/navigation";
import { notFound } from "next/navigation";
import { z } from "zod";
import { getAuthConfig } from "@/lib/auth/config";
import { createAuthClient } from "@/lib/auth/server";
import { getCurrentUser } from "@/lib/auth/user";
import { invitationsEnabled } from "@/lib/affiliate/config";

export async function acceptInvitation(form: FormData) {
  const id = z.string().uuid().safeParse(form.get("invitationId"));
  if (!id.success || !getAuthConfig() || !invitationsEnabled()) notFound();
  if (!await getCurrentUser()) redirect("/account");

  const client = await createAuthClient();
  const { error } = await client.rpc("accept_affiliate_invitation", { p_invitation_id: id.data });
  if (error) {
    if (error.code === "42501") redirect(`/affiliate/invitation/${id.data}?notice=unavailable`);
    console.error("Unable to accept affiliate invitation:", error.code);
    throw new Error("Unable to accept affiliate invitation.");
  }
  redirect(`/affiliate/invitation/${id.data}`);
}
