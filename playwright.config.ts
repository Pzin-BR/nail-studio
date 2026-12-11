import { defineConfig, devices } from '@playwright/test'
export default defineConfig({
  testDir: 'e2e', workers: 1, retries: 0, use: { baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:5173', trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] }, grepInvert: /mobile/ },
    { name: 'mobile', use: { ...devices['Pixel 5'] }, grep: /mobile/ },
  ],
  webServer: process.env.E2E_BASE_URL ? undefined : { command: 'npm run dev', url: 'http://localhost:5173', reuseExistingServer: true },
})
