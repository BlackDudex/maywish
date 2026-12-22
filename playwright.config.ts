import { defineConfig, devices } from "@playwright/test";

process.loadEnvFile(".env.local");

/** Yerel Supabase'in açık olması gerekir (npx supabase start). */
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  workers: 3,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: { baseURL: "http://localhost:3000", locale: "tr-TR", trace: "retain-on-failure", launchOptions: { executablePath: process.env.CHROMIUM_PATH } },
  projects: [
    { name: "masaüstü", use: { ...devices["Desktop Chrome"] } },
    { name: "telefon", use: { ...devices["Pixel 7"] } },
  ],
  webServer: [
    { command: "npm run dev", url: "http://localhost:3000", reuseExistingServer: true },
    { command: "node e2e/shop.mjs", url: "http://localhost:4555/", reuseExistingServer: true },
  ],
});
