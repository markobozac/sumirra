import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers: 4,
  use: { ...devices['Desktop Chrome'], baseURL: 'http://127.0.0.1:4329/studentski-rad/' },
  webServer: {
    command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 4329',
    url: 'http://127.0.0.1:4329/studentski-rad/',
    reuseExistingServer: false,
  },
});
