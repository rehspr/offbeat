import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'tests/browser',
  fullyParallel: true,
  reporter: 'list',
  use: { baseURL: process.env.OFFBEAT_BROWSER_URL || 'http://127.0.0.1:4173/offbeat/' },
  webServer: process.env.OFFBEAT_BROWSER_URL ? undefined : {
    command: 'npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173/offbeat/',
    reuseExistingServer: !process.env.CI,
  },
})
