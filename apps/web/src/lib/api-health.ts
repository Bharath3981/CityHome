import "server-only";

export interface ApiHealth {
  status: "ok";
  service: string;
  time: string;
}

const API_URL = process.env.API_URL ?? "http://localhost:5200";

// Asked by the server while it renders the page. null: the API did not answer.
export async function getApiHealth(): Promise<ApiHealth | null> {
  try {
    const res = await fetch(`${API_URL}/v1/health`, { cache: "no-store", signal: AbortSignal.timeout(3000) });
    return res.ok ? ((await res.json()) as ApiHealth) : null;
  } catch {
    return null;
  }
}
