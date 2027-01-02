"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createAuthClient } from "@/lib/auth/server";
import { getAuthConfig } from "@/lib/auth/config";

const emailSchema = z.string().trim().email().max(254);
const passwordSchema = z.string().min(8).max(72);

function credentials(form: FormData, signup = false) {
  return z.object({
    email: emailSchema,
    password: signup ? passwordSchema : z.string().min(1).max(72),
  }).safeParse({ email: form.get("email"), password: form.get("password") });
}

export async function signIn(form: FormData) {
  const parsed = credentials(form);
  if (!parsed.success) redirect("/account?notice=invalid");
  const client = await createAuthClient(true);
  const { error } = await client.auth.signInWithPassword(parsed.data);
  if (error) redirect("/account?notice=signin-error");
  redirect("/account");
}

export async function signUp(form: FormData) {
  const parsed = credentials(form, true);
  if (!parsed.success) redirect("/account?notice=invalid");
  const config = getAuthConfig();
  if (!config) throw new Error("Supabase authentication is not configured.");
  const client = await createAuthClient(true);
  const { data, error } = await client.auth.signUp({
    ...parsed.data,
    options: { emailRedirectTo: `${config.siteUrl}/auth/confirm` },
  });
  if (error) {
    const code = error.code && /^[a-z0-9_]{1,80}$/.test(error.code) ? error.code : "unknown";
    console.error("Account registration failed:", { code, status: error.status });
    redirect("/account?notice=signup-error");
  }
  if (data.session) {
    const { error: signOutError } = await client.auth.signOut();
    if (signOutError) throw new Error("Failed to clear an unverified signup session.");
    redirect("/account?notice=verification-required");
  }
  redirect("/account?notice=check-email");
}

export async function signOut(form: FormData) {
  const client = await createAuthClient(true);
  const { error } = await client.auth.signOut();
  if (error) redirect(form.get("from") === "manage" ? "/manage?notice=signout-error" : "/account?notice=signout-error");
  redirect("/account");
}

export async function requestPasswordReset(form: FormData) {
  const email = emailSchema.safeParse(form.get("email"));
  if (!email.success) redirect("/account/forgot?notice=invalid");
  const config = getAuthConfig();
  if (!config) throw new Error("Supabase authentication is not configured.");
  const client = await createAuthClient(true);
  const { error } = await client.auth.resetPasswordForEmail(email.data, {
    redirectTo: `${config.siteUrl}/auth/confirm`,
  });
  if (error) redirect("/account/forgot?notice=error");
  redirect("/account/forgot?notice=sent");
}

export async function updatePassword(form: FormData) {
  const password = passwordSchema.safeParse(form.get("password"));
  const confirmation = form.get("confirmation");
  if (!password.success || confirmation !== password.data) redirect("/account/reset?notice=invalid");
  const client = await createAuthClient(true);
  const { data, error: userError } = await client.auth.getUser();
  if (userError || !data.user) redirect("/account?notice=reset-expired");
  const { error } = await client.auth.updateUser({ password: password.data });
  if (error) redirect("/account/reset?notice=error");
  redirect("/account?notice=password-updated");
}
