import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests/browser', testMatch: 'offline-contact.spec.mjs', outputDir: './node_modules/.cache/playwright-offline-results', workers: 1, timeout: 120000, reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:5175', channel: process.env.PLAYWRIGHT_CHANNEL || (process.platform === 'win32' ? 'msedge' : 'chromium'), headless: true, actionTimeout: 15000 },
  webServer: { command: 'npm run dev -- --host 127.0.0.1 --port 5175 --strictPort', url: 'http://127.0.0.1:5175/login', reuseExistingServer: false, env: { VITE_SUPABASE_URL: 'http://127.0.0.1:54321', VITE_SUPABASE_ANON_KEY: 'demo-only', VITE_OFFLINE_MODE: 'true' } },
})
