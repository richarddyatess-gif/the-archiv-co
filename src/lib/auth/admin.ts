import { notFound } from "next/navigation";
import { getAuthConfig } from "./config";
import { createAuthClient } from "./server";
import { getCurrentUser } from "./user";

export async function requireBusinessAdministrator() {
  if (!getAuthConfig()) notFound();
  const user = await getCurrentUser();
  if (!user) notFound();

  const client = await createAuthClient();
  const { data, error } = await client
    .from("business_administrators")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) throw new Error("Unable to verify business administrator access.");
  if (!data) notFound();
  return client;
}
