import assert from "node:assert/strict";
import { after, test } from "node:test";
import { formatInvitationExpiry, sendAffiliateInvitation } from "../src/lib/affiliate/email.ts";

const originalFetch = globalThis.fetch;
after(() => { globalThis.fetch = originalFetch; });

const options = {
  key: "re_test_key",
  sender: "partners@example.test",
  email: "partner@example.test",
  invitationId: "11111111-1111-4111-8111-111111111111",
  expiresAt: "2027-01-07T20:00:00.123456+00:00",
  siteUrl: "https://example.test",
  projectUrl: "https://project.example.test",
};

test("invitation email uses a stable retry key and the actual expiry", async () => {
  const requests = [];
  globalThis.fetch = async (url, init) => {
    requests.push({ url, ...init, body: JSON.parse(init.body) });
    return new Response(JSON.stringify({ id: "test-delivery" }), { status: 200 });
  };
  await sendAffiliateInvitation(options);
  await sendAffiliateInvitation(options);
  const [request, retry] = requests;
  assert.equal(retry.headers["Idempotency-Key"], request.headers["Idempotency-Key"]);
  assert.deepEqual(retry.body, request.body);
  assert.equal(request.url, "https://api.resend.com/emails");
  assert.equal(request.headers["Idempotency-Key"], `affiliate-invitation/${options.invitationId}`);
  assert.deepEqual(request.body.to, [options.email]);
  assert.match(request.body.html, /2027-01-07 20:00:00 UTC/);
  assert.match(request.body.text, /2027-01-07 20:00:00 UTC/);
  assert.match(request.body.text, /https:\/\/example\.test\/affiliate\/invitation\/11111111-1111-4111-8111-111111111111/);
  assert.equal(formatInvitationExpiry(options.expiresAt), "2027-01-07 20:00:00 UTC");
});

test("invitation delivery failures are not reported as success", async () => {
  globalThis.fetch = async () => new Response("failed", { status: 503 });
  await assert.rejects(sendAffiliateInvitation(options), /delivery was not confirmed/);
  globalThis.fetch = async () => new Response("{}", { status: 200 });
  await assert.rejects(sendAffiliateInvitation(options), /invalid response/);
  globalThis.fetch = async () => { throw new Error("network unavailable"); };
  await assert.rejects(sendAffiliateInvitation(options), /network unavailable/);
});
