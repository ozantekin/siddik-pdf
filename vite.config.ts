import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  optimizeDeps: { exclude: ["mupdf"] },
  build: { target: "esnext" },
  worker: { format: "es" },
  test: { environment: "node", include: ["src/**/*.test.ts", "tests/*.test.ts"] },
});
