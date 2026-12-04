import { defineConfig } from "@playwright/test";

const baseURL = process.env.MENU_E2E_URL ?? "http://localhost:3187";

export default defineConfig({
  testDir: "./tests/menu/e2e",
  use: { baseURL, browserName: "chromium", viewport: { width: 360, height: 800 } },
  webServer: process.env.MENU_E2E_URL
    ? undefined
    : {
        command: "node node_modules/next/dist/bin/next start -H localhost -p 3187",
        url: new URL("/file.svg", baseURL).href,
        stdout: "pipe",
      },
});
