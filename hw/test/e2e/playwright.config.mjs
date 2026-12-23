import { existsSync } from 'node:fs';
import { defineConfig } from '@playwright/test';

const local = '/opt/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell';
const executablePath = process.env.E2E_CHROMIUM || (existsSync(local) ? local : undefined);

export default defineConfig({
  testDir: 'tests',
  globalSetup: './global-setup.mjs',
  workers: 1, // one shared database and dispatcher
  retries: 0, // a retry would hide the first result
  timeout: 240_000,
  reporter: [['list']],
  use: {
    baseURL: process.env.E2E_BASE_URL || 'http://127.0.0.1:3430',
    viewport: { width: 960, height: 600 },
    acceptDownloads: true,
    launchOptions: { executablePath },
  },
});
