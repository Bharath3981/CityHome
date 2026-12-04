import type { NextConfig } from "next";

const API_URL = process.env.API_URL ?? "http://localhost:5200";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  distDir: process.env.NEXT_DIST_DIR || ".next", // the end-to-end tests build somewhere else
  // The browser calls /api/... on the web app's own address, and Next.js forwards it to the API. One origin: no CORS,
  // and login cookies stay first-party.
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API_URL}/:path*` }];
  },
};

export default nextConfig;
