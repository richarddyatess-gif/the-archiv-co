import { createAuthClient } from "./server";

export async function getCurrentUser() {
  const client = await createAuthClient();
  const { data, error } = await client.auth.getUser();
  if (error && error.name !== "AuthSessionMissingError") {
    throw new Error(`Unable to verify the account session: ${error.name}`);
  }
  return data.user;
}
