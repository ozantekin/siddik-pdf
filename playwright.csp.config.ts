import { defineConfig } from "@playwright/test";
// Üretim derlemesini, Tauri'deki CSP ile birlikte sınar (geliştirme sunucusu satır içi betik kullandığı için uygun değildir).
export default defineConfig({
  testDir: "tests/csp",
  timeout: 300000,
  workers: 1,
  webServer: { command: "npx vite build && npx vite preview --port 5175 --strictPort", url: "http://localhost:5175", reuseExistingServer: false, timeout: 240000 },
  use: { baseURL: "http://localhost:5175" },
  projects: [{ name: "chromium", use: { browserName: "chromium" } }],
});
