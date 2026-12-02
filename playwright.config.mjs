import {defineConfig} from '@playwright/test'
export default defineConfig({
  testDir:'./tests', timeout:120000, workers:2,
  use:{ channel:process.env.PW_CHANNEL || undefined, reducedMotion:'reduce' },
  projects:[{name:'desktop',use:{viewport:{width:1440,height:900}}},{name:'mobile',use:{viewport:{width:390,height:844}}}],
  webServer:{ command:'npm run dev -w @hcm/web -- --host 127.0.0.1 --strictPort', url:'http://127.0.0.1:5173',reuseExistingServer:!process.env.CI }
})
