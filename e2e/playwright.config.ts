// End-to-end tests drive a real browser against their OWN API and web server, on other ports and the TEST database,
// so the shop you are working on is never touched. Needs: docker compose up -d
import { defineConfig, devices } from "@playwright/test";

const API = "http://localhost:5201";
const WEB = "http://localhost:3201";

export default defineConfig({
  testDir: "tests",
  workers: 1, // one database
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: WEB,
    trace: "retain-on-failure",
    ...devices["Desktop Chrome"],
    // locally the installed Google Chrome is used; CI installs Playwright's own Chromium
    channel: process.env.CI ? undefined : "chrome",
  },
  webServer: [
    { command: "node scripts/e2e-server.mjs", cwd: "../apps/api", url: `${API}/v1/health/ready`, reuseExistingServer: false, timeout: 120_000 },
    {
      command: "yarn build && yarn next start --port 3201",
      cwd: "../apps/web",
      env: { NEXT_DIST_DIR: ".next-e2e", API_URL: API, SITE_URL: WEB },
      url: WEB,
      reuseExistingServer: false,
      timeout: 240_000,
    },
  ],
});
