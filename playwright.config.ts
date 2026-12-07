import { defineConfig } from '@playwright/test';

const hostedUrl = process.env.PDF_STUDIO_TEST_URL;

export default defineConfig({
  testDir: './tests/browser',
  use: {
    baseURL: hostedUrl ?? 'http://127.0.0.1:4173/pdf-studio/',
    browserName: 'chromium',
    launchOptions: { executablePath: process.env.PDF_STUDIO_CHROME || undefined },
  },
  webServer: hostedUrl ? undefined : {
    command: 'node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173/pdf-studio/',
    reuseExistingServer: !process.env.CI,
  },
});
