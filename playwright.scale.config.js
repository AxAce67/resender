import { defineConfig } from "@playwright/test";
import ui from "./playwright.config.js";

const baseURL = "http://127.0.0.1:4198";
export default defineConfig({
  testDir: "benchmarks",
  outputDir: "node_modules/.cache/resender-scale",
  workers: 1,
  timeout: 600_000,
  use: { baseURL, browserName: "chromium" },
  webServer: {
    command: "npx vite --host 127.0.0.1 --port 4198 --strictPort",
    url: baseURL,
    env: ui.webServer.env
  }
});
