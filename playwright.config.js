import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:4197";
const out = "node_modules/.cache/resender-ui";

export default defineConfig({
  testDir: "tests",
  outputDir: "node_modules/.cache/resender-results",
  workers: 2,
  projects: ["chromium", "firefox", "webkit"].map((browserName) => ({ name: browserName, use: { browserName } })),
  timeout: 45_000,
  fullyParallel: true,
  expect: { timeout: 10_000 },
  use: { actionTimeout: 10_000, baseURL, locale: "en-US", viewport: { width: 1440, height: 960 }, reducedMotion: "reduce" },
  webServer: {
    command: `npx vite build --outDir ${out} && npx vite preview --outDir ${out} --host 127.0.0.1 --port 4197 --strictPort`,
    url: baseURL,
    env: {
      VITE_APPWRITE_ENDPOINT: "https://appwrite.example.com/v1",
      VITE_APPWRITE_PROJECT_ID: "example",
      VITE_SIGNUP_OPEN: "true",
      VITE_TURNSTILE_SITE_KEY: "",
      VITE_STATUS_PAGE: "true"
    }
  }
});
