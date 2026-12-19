import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 120000,
  workers: 1,
  retries: process.env.CI ? 2 : 0,
  webServer: { command: "npx vite --port 5174", url: "http://localhost:5174", reuseExistingServer: !process.env.CI },
  use: { baseURL: "http://localhost:5174", screenshot: "only-on-failure" },
  projects: [
    { name: "chromium", use: { browserName: "chromium" } },
    { name: "webkit", use: { browserName: "webkit" } },
  ],
});
