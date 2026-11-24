import { defineConfig } from '@playwright/test';

const PORT = process.env.ENERGY_PORTAL_PORT ?? '5085';
const BASE_URL = process.env.ENERGY_PORTAL_URL ?? `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
  },
  webServer: process.env.ENERGY_PORTAL_URL
    ? undefined
    : {
        command: `dotnet run --project src/EnergyPortal.Api/EnergyPortal.Api.csproj --no-launch-profile --urls ${BASE_URL}`,
        url: `${BASE_URL}/health`,
        reuseExistingServer: !process.env.CI,
        timeout: 30_000,
        env: {
          ...process.env,
          ASPNETCORE_ENVIRONMENT: 'Testing',
        },
      },
  projects: [
    {
      name: 'api-smoke',
      testMatch: /.*\.smoke\.spec\.ts/,
    },
  ],
});
