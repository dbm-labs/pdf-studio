import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/browser',
  use: {
    baseURL: 'http://127.0.0.1:4173/pdf-studio/',
    browserName: 'chromium',
    launchOptions: { executablePath: process.env.PDF_STUDIO_CHROME || undefined },
  },
  webServer: {
    command: 'node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173/pdf-studio/',
    reuseExistingServer: !process.env.CI,
  },
});
