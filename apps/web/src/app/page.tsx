import { connection } from "next/server";
import { ApiStatus } from "@/components/api-status";
import { getApiHealth } from "@/lib/api-health";
import { SITE } from "@/lib/site";

// Phase 0: a Server Component that calls the API on every request, to prove the two apps are connected.
// Phase 1 replaces it with the catalog.
export default async function HomePage() {
  await connection(); // render when a request arrives, not at build time
  const health = await getApiHealth();

  return (
    <section className="space-y-4">
      <h1 className="text-3xl font-bold">{SITE.tagline}</h1>
      <p className="text-gray-700">The shop is being built. The catalog arrives next.</p>
      <ApiStatus online={health !== null} />
    </section>
  );
}
