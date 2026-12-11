import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests', testIgnore: '**/legacy-live.spec.ts', workers: 1, reporter: 'list',outputDir:'test-results/demo-'+Date.now(),
  use: { baseURL: 'http://127.0.0.1:5174', headless: true, reducedMotion: 'reduce', launchOptions: { executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' } },
  webServer: { command: 'npm run dev -- --port 5174', env: { VITE_DATA_MODE: 'demo' }, url: 'http://127.0.0.1:5174', reuseExistingServer: false }
});
