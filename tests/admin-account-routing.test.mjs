import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { registerHooks } from "node:module";
import { test } from "node:test";
import ts from "typescript";

const mock = (source) => ({ url: `data:text/javascript,${encodeURIComponent(source)}`, shortCircuit: true });
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "react/jsx-runtime") return mock("export const jsx = (type, props) => ({type, props}); export const jsxs = jsx; export const Fragment = 'fragment';");
    if (specifier === "next/link") return mock("export default function Link() {}");
    if (specifier === "next/navigation") return mock("export function redirect(url) { throw new Error('redirect:' + url); }");
    if (specifier === "@/components/gallery-shell") return mock("export function GalleryShell() {}");
    if (specifier === "@/lib/auth/config") return mock("export function getAuthConfig() { return globalThis.accountRoutingTest.config; }");
    if (specifier === "@/lib/auth/user") return mock("export async function getCurrentUser() { return globalThis.accountRoutingTest.user; }");
    if (specifier === "@/lib/auth/server") return mock("export async function createAuthClient() { return globalThis.accountRoutingTest.client; }");
    if (specifier === "@/lib/auth/admin") return mock(`
      export async function isBusinessAdministrator(client, id) {
        globalThis.accountRoutingTest.checkedId = id;
        if (globalThis.accountRoutingTest.error) throw new Error("admin lookup failed");
        return globalThis.accountRoutingTest.admin;
      }
    `);
    if (specifier === "./actions") return mock("export function signIn() {} export function signOut() {} export function signUp() {}");
    return nextResolve(specifier, context);
  },
});

const source = await readFile(new URL("../src/app/account/page.tsx", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext } }).outputText;
const { default: AccountPage } = await import(`data:text/javascript,${encodeURIComponent(compiled)}`);
const { signOut } = await import("../src/app/account/actions.ts");

test("only signed-in administrators are redirected from the account page", async () => {
  const state = globalThis.accountRoutingTest = { config: {}, user: { id: "admin-id" }, admin: true, client: {} };
  await assert.rejects(AccountPage({ searchParams: Promise.resolve({}) }), /redirect:\/manage$/);
  assert.equal(state.checkedId, "admin-id");
  await assert.rejects(AccountPage({ searchParams: Promise.resolve({ notice: "password-updated" }) }), /redirect:\/manage\?notice=password-updated$/);

  state.admin = false;
  assert.ok(await AccountPage({ searchParams: Promise.resolve({}) }));
  state.error = true;
  await assert.rejects(AccountPage({ searchParams: Promise.resolve({}) }), /admin lookup failed/);
  state.user = null;
  state.checkedId = null;
  assert.ok(await AccountPage({ searchParams: Promise.resolve({}) }));
  assert.equal(state.checkedId, null);
});

test("sign-out reports failures in the originating account area", async () => {
  globalThis.accountRoutingTest = { client: { auth: { signOut: async () => ({ error: true }) } } };
  const form = new FormData();
  form.set("from", "manage");
  await assert.rejects(signOut(form), /redirect:\/manage\?notice=signout-error$/);
  form.delete("from");
  await assert.rejects(signOut(form), /redirect:\/account\?notice=signout-error$/);
  globalThis.accountRoutingTest.client.auth.signOut = async () => ({ error: null });
  await assert.rejects(signOut(form), /redirect:\/account$/);
});
