import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  workers: 1,
  snapshotPathTemplate: "../docs/screenshots/campus/{arg}{ext}",
  use: { baseURL: process.env.CAMPUS_WEB_URL ?? "http://127.0.0.1:4190", reducedMotion: "reduce",
    trace: "retain-on-failure" },
});
