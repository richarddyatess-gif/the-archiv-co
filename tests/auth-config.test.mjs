import assert from "node:assert/strict";
import { after, test } from "node:test";
import { getAuthConfig, getLocalDevelopmentActionOrigins } from "../src/lib/auth/config.ts";

const keys = ["SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY", "SITE_URL", "DEV_SERVER_ACTION_ORIGINS"];
const original = new Map(keys.map((key) => [key, process.env[key]]));

after(() => {
  for (const [key, value] of original) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

test("authentication stays disabled without project settings and rejects partial setup", () => {
  for (const key of keys) delete process.env[key];
  assert.equal(getAuthConfig(), null);
  process.env.SUPABASE_URL = "https://example.supabase.co";
  assert.throws(getAuthConfig, /incomplete/);
});

test("authentication accepts publishable configuration but rejects secrets and unsafe origins", () => {
  process.env.SUPABASE_URL = "https://example.supabase.co/";
  process.env.SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test";
  process.env.SITE_URL = "http://localhost:3000/";
  assert.equal(getAuthConfig().siteUrl, "http://localhost:3000");

  process.env.SUPABASE_PUBLISHABLE_KEY = "sb_secret_test";
  assert.throws(getAuthConfig, /publishable key/);
  process.env.SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test";
  process.env.SITE_URL = "http://example.com";
  assert.throws(getAuthConfig, /HTTPS origins/);
  process.env.SITE_URL = "https://example.com/path";
  assert.throws(getAuthConfig, /HTTPS origins/);
});

test("development action origins permit only explicit local hosts and ports", () => {
  delete process.env.DEV_SERVER_ACTION_ORIGINS;
  assert.deepEqual(getLocalDevelopmentActionOrigins(), []);
  process.env.DEV_SERVER_ACTION_ORIGINS = "localhost:3187, 127.0.0.1:3187";
  assert.deepEqual(getLocalDevelopmentActionOrigins(), ["localhost:3187", "127.0.0.1:3187"]);
  for (const invalid of ["*.example.com", "localhost", "example.com:3187", "localhost:3187/path", "user@localhost:3187"]) {
    process.env.DEV_SERVER_ACTION_ORIGINS = invalid;
    assert.throws(getLocalDevelopmentActionOrigins, /local hosts with explicit ports/);
  }
});
