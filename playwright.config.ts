import { defineConfig, devices } from "@playwright/test";

const deployedURL = process.env.PLAYWRIGHT_BASE_URL;
const baseURL = deployedURL ?? "http://127.0.0.1:3100";

export default defineConfig({
  testDir: "./tests/ui",
  forbidOnly: Boolean(process.env.CI),
  fullyParallel: true,
  workers: 2,
  reporter: "list",
  use: { baseURL, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: deployedURL ? undefined : {
    command: "npm run dev -- --hostname 127.0.0.1 --port 3100",
    url: `${baseURL}/api/v1/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 45_000,
    env: {
      NEXT_TELEMETRY_DISABLED: "1",
      CLUBIQ_LOCAL_DEMO: "0",
      APP_URL: baseURL,
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? "postgresql://clubiq:clubiq-local-only@127.0.0.1:5434/clubiq",
      JOBS_SECRET: "clubiq-browser-tests-jobs-secret-000000",
      AUTH_SECRET: "clubiq-browser-tests-auth-secret-000000",
      PRIVACY_NOTICE_VERSION: "browser-fixture",
      PRIVACY_NOTICE_TEXT: "Automated browser test fixture.",
    },
  },
});
