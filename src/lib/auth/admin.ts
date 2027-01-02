import { notFound } from "next/navigation";
import { getAuthConfig } from "./config";
import { createAuthClient } from "./server";
import { getCurrentUser } from "./user";

export async function isBusinessAdministrator(client: Awaited<ReturnType<typeof createAuthClient>>, userId: string) {
  const { data, error } = await client
    .from("business_administrators")
    .select("user_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error("Unable to verify business administrator access.");
  return Boolean(data);
}

export async function requireBusinessAdministrator() {
  if (!getAuthConfig()) notFound();
  const user = await getCurrentUser();
  if (!user) notFound();

  const client = await createAuthClient();
  if (!await isBusinessAdministrator(client, user.id)) notFound();
  return client;
}
