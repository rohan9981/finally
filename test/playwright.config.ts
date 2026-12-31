import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  globalSetup: "./docker.ts",
  workers: 1, // All tests share one app container
  forbidOnly: !!process.env.CI,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:8001",
    viewport: { width: 1440, height: 900 },
    trace: "retain-on-failure",
  },
});
