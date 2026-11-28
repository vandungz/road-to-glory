import { defineConfig, devices } from '@playwright/test';
const baseURL='https://localhost:3443';
export default defineConfig({
  testDir:'./tests/readiness/browser',workers:1,fullyParallel:false,retries:0,
  globalSetup:'./scripts/readiness/browser-setup.mjs',
  timeout:60_000,expect:{timeout:15_000},
  outputDir:'output/playwright/readiness/browser',
  reporter:[['list'],['json',{outputFile:'output/playwright/readiness/browser.json'}]],
  use:{baseURL,ignoreHTTPSErrors:true,viewport:{width:1440,height:1000},screenshot:'only-on-failure',trace:'off'},
  projects:[
    {name:'chromium',use:{...devices['Desktop Chrome']}},
    {name:'firefox',use:{...devices['Desktop Firefox']}},
    {name:'webkit',use:{...devices['Desktop Safari']}},
  ],
});
