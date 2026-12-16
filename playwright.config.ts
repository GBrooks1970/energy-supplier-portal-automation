import { defineConfig, devices } from '@playwright/test';

const PORT = process.env.ENERGY_PORTAL_PORT ?? '5085';
const BASE_URL = process.env.ENERGY_PORTAL_URL ?? `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: './tests',
  testIgnore: ['**/EnergyPortal.Api.Tests/**'],
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: process.env.ENERGY_PORTAL_URL
    ? undefined
    : {
        command: `dotnet run --project src/EnergyPortal.Api/EnergyPortal.Api.csproj --no-launch-profile --urls ${BASE_URL}`,
        url: `${BASE_URL}/health`,
        reuseExistingServer: process.env.PLAYWRIGHT_REUSE_SERVER === '1',
        timeout: 30_000,
        env: {
          ...process.env,
          ASPNETCORE_ENVIRONMENT: 'Testing',
          ENERGY_PORTAL_FIXED_UTC: '2026-11-24T12:00:00Z',
        },
      },
  projects: [
    {
      name: 'api',
      testMatch: /tests\/(api|e2e\/health\.smoke).*\.spec\.ts/,
    },
    {
      name: 'desktop-chromium',
      testMatch: /tests\/e2e\/portal-journeys\.spec\.ts/,
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'mobile-pixel',
      testMatch: /tests\/e2e\/portal-journeys\.spec\.ts/,
      use: { ...devices['Pixel 7'] },
    },
    {
      name: 'mobile-iphone',
      testMatch: /tests\/e2e\/portal-journeys\.spec\.ts/,
      use: { ...devices['iPhone 14'], defaultBrowserType: 'chromium' },
    },
    {
      name: 'resilience',
      testMatch: /tests\/resilience\/.*\.spec\.ts/,
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'a11y',
      testMatch: /tests\/a11y\/.*\.spec\.ts/,
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
