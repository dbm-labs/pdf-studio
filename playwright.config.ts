import { defineConfig } from '@playwright/test';

const hostedUrl = process.env.PDF_STUDIO_TEST_URL;
const previewUrl = 'http://127.0.0.1:4179/pdf-studio/';

export default defineConfig({
  testDir: './tests/browser',
  use: {
    baseURL: hostedUrl ?? previewUrl,
    browserName: 'chromium',
    launchOptions: { executablePath: process.env.PDF_STUDIO_CHROME || undefined },
  },
  webServer: hostedUrl ? undefined : {
    command: 'node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4179 --strictPort',
    url: previewUrl,
    reuseExistingServer: false,
  },
});
