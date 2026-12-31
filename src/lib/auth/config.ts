export function getAuthConfig() {
  const projectUrl = process.env.SUPABASE_URL;
  const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;
  const siteUrl = process.env.SITE_URL;

  if (!projectUrl && !publishableKey) return null;
  if (!projectUrl || !publishableKey || !siteUrl) {
    throw new Error("Supabase authentication configuration is incomplete.");
  }
  if (!publishableKey.startsWith("sb_publishable_")) {
    throw new Error("SUPABASE_PUBLISHABLE_KEY must be a Supabase publishable key.");
  }

  const project = new URL(projectUrl);
  const site = new URL(siteUrl);
  for (const url of [project, site]) {
    const localHttp = url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname);
    if ((!localHttp && url.protocol !== "https:") || url.username || url.password || url.search || url.hash || url.pathname !== "/") {
      throw new Error("Authentication URLs must be valid HTTPS origins, or local HTTP origins.");
    }
  }
  return { projectUrl: project.origin, publishableKey, siteUrl: site.origin };
}

export function getLocalDevelopmentActionOrigins() {
  const configured = process.env.DEV_SERVER_ACTION_ORIGINS;
  if (!configured) return [];

  return configured.split(",").map((entry) => {
    const host = entry.trim();
    let url: URL;
    try {
      url = new URL(`http://${host}`);
    } catch {
      throw new Error("Development Server Action origins must be local hosts with explicit ports.");
    }
    if (!["localhost", "127.0.0.1"].includes(url.hostname) || !url.port ||
        url.host !== host || url.username || url.password || url.pathname !== "/" ||
        url.search || url.hash) {
      throw new Error("Development Server Action origins must be local hosts with explicit ports.");
    }
    return url.host;
  });
}
