import { defineConfig } from "@playwright/test";

const baseURL = process.env.WEB_TEST_BASE_URL;
if (!baseURL) {
  throw new Error("WEB_TEST_BASE_URL is required for npm run test:e2e:hosted.");
}

export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: "hosted-portal.spec.ts",
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: "list",
  outputDir: process.env.RUNNER_TEMP ? `${process.env.RUNNER_TEMP}/web-hosted-results` : "test-results/hosted",
  use: {
    baseURL,
    trace: "off",
    video: "off",
    screenshot: "off",
    acceptDownloads: false,
  },
});
