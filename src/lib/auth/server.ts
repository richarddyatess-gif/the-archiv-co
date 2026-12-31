import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getAuthConfig } from "./config";

export async function createAuthClient(writable = false) {
  const config = getAuthConfig();
  if (!config) throw new Error("Supabase authentication is not configured.");
  const store = await cookies();

  return createServerClient(config.projectUrl, config.publishableKey, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (updates) => {
        if (!writable) throw new Error("Session refresh must occur before rendering.");
        updates.forEach(({ name, value, options }) => store.set(name, value, options));
      },
    },
  });
}
