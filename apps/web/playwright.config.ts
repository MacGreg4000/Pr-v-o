import { defineConfig } from '@playwright/test';
// Chrome installé sur la machine, ou le navigateur indiqué par E2E_BROWSER. Aucun téléchargement.
export default defineConfig({
  testDir: 'e2e', timeout: 90_000, workers: 1, reporter: 'line', outputDir: 'test-results',
  use: { baseURL: process.env.E2E_URL ?? 'http://localhost:8099', ...(process.env.E2E_BROWSER ? { launchOptions: { executablePath: process.env.E2E_BROWSER } } : { channel: 'chrome' }), locale: 'fr-BE', acceptDownloads: true, screenshot: 'only-on-failure' },
});
