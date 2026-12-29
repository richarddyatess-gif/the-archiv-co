import { NextStudio } from "next-sanity/studio";
import config from "../../../../sanity.config";

export const dynamic = "force-static";
export { metadata, viewport } from "next-sanity/studio";

export default function AdminPage() {
  if (!config) {
    return (
      <main className="admin-setup">
        <h1>Content studio not connected</h1>
        <p>Set the Sanity project ID and dataset for this deployment, then rebuild the site.</p>
        <p>See the project development guide for setup instructions.</p>
      </main>
    );
  }
  return <NextStudio config={config} />;
}
