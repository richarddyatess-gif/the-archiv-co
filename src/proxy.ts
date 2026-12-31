import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getAuthConfig } from "@/lib/auth/config";

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  response.headers.set("Cache-Control", "private, no-store");
  const config = getAuthConfig();
  if (!config) return response;

  const client = createServerClient(config.projectUrl, config.publishableKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (updates, headers) => {
        updates.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        updates.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers).forEach(([name, value]) => response.headers.set(name, value));
        response.headers.set("Cache-Control", "private, no-store");
      },
    },
  });
  const { error } = await client.auth.getClaims();
  if (error && error.name !== "AuthSessionMissingError") {
    console.error("Authentication session verification failed:", error.name);
  }
  return response;
}

export const config = { matcher: ["/account/:path*", "/auth/:path*", "/manage/:path*", "/affiliate/:path*"] };
