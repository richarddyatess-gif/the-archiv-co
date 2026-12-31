import { NextResponse, type NextRequest } from "next/server";
import { createAuthClient } from "@/lib/auth/server";
import { getAuthConfig } from "@/lib/auth/config";

export async function GET(request: NextRequest) {
  const config = getAuthConfig();
  if (!config) throw new Error("Supabase authentication is not configured.");
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type");
  const validToken = tokenHash && /^[a-zA-Z0-9._~-]{8,512}$/.test(tokenHash);
  let destination = "/account?notice=confirmation-error";

  if (validToken && (type === "email" || type === "recovery")) {
    const client = await createAuthClient(true);
    const { error } = await client.auth.verifyOtp({ token_hash: tokenHash, type });
    if (!error) destination = type === "recovery" ? "/account/reset" : "/account?notice=confirmed";
  }
  const response = NextResponse.redirect(new URL(destination, config.siteUrl));
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}
