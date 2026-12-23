import { defineConfig, type PlaywrightTestConfig } from '@playwright/test';

const config: PlaywrightTestConfig = defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  globalSetup: './tests/e2e/build-extension.ts',
  fullyParallel: true,
  workers: 4,
  retries: 1,
  reporter: 'list',
  use: { trace: 'retain-on-failure' },
});
export default config;
