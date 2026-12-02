import { defineConfig } from '@playwright/test'

const deployedOrigin = process.env.HCM202_E2E_ORIGIN

export default defineConfig({
  testDir: './tests',
  testMatch: deployedOrigin ? '**/live-classroom.spec.mjs' : '**/*.spec.mjs',
  timeout: 120000,
  workers: 2,
  use: {
    browserName: process.env.PW_BROWSER || 'chromium',
    channel: process.env.PW_CHANNEL || undefined,
    reducedMotion: 'reduce',
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
    { name: 'mobile', use: { viewport: { width: 390, height: 844 } } },
  ],
  webServer: deployedOrigin ? [] : [
    {
      command: 'node apps/server/src/index.ts',
      url: 'http://127.0.0.1:3001/ready',
      env: {
        ...process.env,
        PORT: '3001',
        DATABASE_URL: process.env.PLAYWRIGHT_DATABASE_URL || 'pglite://memory',
        HOST_USERNAME: 'giangvien',
        HOST_PASSWORD: 'hcm202-host-dev',
        RATE_LIMIT_SCALE: '50',
      },
      reuseExistingServer: false,
    },
    {
      command: 'npm run dev -w @hcm/web -- --host 127.0.0.1 --strictPort',
      url: 'http://127.0.0.1:5173',
      reuseExistingServer: !process.env.CI,
    },
  ],
})
