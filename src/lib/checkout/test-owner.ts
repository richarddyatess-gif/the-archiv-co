import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { z } from "zod";

const cookieName = "archiv_local_test_owner";
const ownerToken = z.string().regex(/^[0-9a-f]{64}$/);

export async function testOwnerDigest(create: boolean) {
  const store = await cookies();
  const current = store.get(cookieName)?.value;
  const parsed = ownerToken.safeParse(current);
  if (current && !parsed.success) throw new Error("Invalid local test owner cookie.");
  if (!parsed.success && !create) return null;
  const token = parsed.success ? parsed.data : randomBytes(32).toString("hex");
  if (!parsed.success) store.set(cookieName, token, { httpOnly: true, sameSite: "strict", path: "/", maxAge: 86400 });
  return createHash("sha256").update(token).digest("hex");
}
