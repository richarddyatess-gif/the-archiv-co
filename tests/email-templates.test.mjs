import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

for (const [file, type] of [
  ["confirm-signup.html", "email"],
  ["reset-password.html", "recovery"],
]) {
  test(`${file} preserves the Supabase verification link`, async () => {
    const template = await readFile(new URL(`../supabase/email-templates/${file}`, import.meta.url), "utf8");
    const href = `href="{{ .RedirectTo }}?token_hash={{ .TokenHash }}&amp;type=${type}"`;
    assert.equal(template.split(href).length - 1, 1);
  });
}
