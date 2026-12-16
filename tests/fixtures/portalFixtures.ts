import { test as base, expect, type APIRequestContext, type Page } from '@playwright/test';
import { ALICE_CREDENTIALS, BOB_CREDENTIALS, TEST_READING_DATE } from './testData';

export { ALICE_CREDENTIALS, BOB_CREDENTIALS, TEST_READING_DATE };

export interface CustomerSession {
  token: string;
  accountId: string;
  customerName: string;
}

export interface FaultRuleInput {
  target: 'billing-sync' | 'payment-gateway' | 'tariff-lookup';
  mode: 'http-503' | 'timeout' | 'malformed-json';
  delayMs?: number;
  remainingHits?: number;
}

export interface FaultController {
  inject(rule: FaultRuleInput): Promise<void>;
  clear(): Promise<void>;
}

interface PortalFixtures {
  customerSession: CustomerSession;
  authedRequest: APIRequestContext;
  authenticatedPage: Page;
  readOnlySession: CustomerSession;
  readOnlyAuthedRequest: APIRequestContext;
  readOnlyAuthenticatedPage: Page;
  faultController: FaultController;
}

async function waitForDashboardHydrated(page: Page): Promise<void> {
  await expect(page.getByRole('heading', { name: /Account overview/i })).toBeVisible();
  await expect(page.getByTestId('current-balance')).not.toHaveText('Unavailable');
  await expect(page.getByTestId('usage-summary')).toBeVisible();
  await expect(page.getByTestId('dd-current')).toBeVisible();
  await expect(page.getByTestId('solar-summary')).toBeVisible();
}

export const test = base.extend<PortalFixtures>({
  faultController: async ({ request }, use) => {
    const controller: FaultController = {
      async inject(rule) {
        const res = await request.post('/api/test/faults', { data: rule });
        expect(res.status()).toBe(200);
      },
      async clear() {
        const res = await request.delete('/api/test/faults');
        expect(res.status()).toBe(200);
      },
    };
    await use(controller);
    await request.delete('/api/test/faults');
  },

  customerSession: async ({ request }, use) => {
    const resetRes = await request.post('/api/test/reset');
    expect(resetRes.status()).toBe(200);

    const loginRes = await request.post('/api/auth/login', {
      data: {
        email: ALICE_CREDENTIALS.email,
        password: ALICE_CREDENTIALS.password,
      },
    });
    expect(loginRes.status()).toBe(200);
    const session = (await loginRes.json()) as CustomerSession;
    await use(session);
  },

  authedRequest: async ({ playwright, baseURL, customerSession }, use) => {
    const context = await playwright.request.newContext({
      baseURL,
      extraHTTPHeaders: {
        Authorization: `Bearer ${customerSession.token}`,
      },
    });
    await use(context);
    await context.dispose();
  },

  authenticatedPage: async ({ page, customerSession }, use) => {
    await page.addInitScript((session) => {
      window.localStorage.setItem('energy_portal_session', JSON.stringify(session));
    }, customerSession);
    await page.goto('/');
    await waitForDashboardHydrated(page);
    await use(page);
  },

  // Read-only fixtures authenticate without ever calling POST /api/test/reset,
  // making @smoke safe against non-Testing / read-only environments.
  readOnlySession: async ({ request }, use) => {
    const loginRes = await request.post('/api/auth/login', {
      data: {
        email: ALICE_CREDENTIALS.email,
        password: ALICE_CREDENTIALS.password,
      },
    });
    expect(loginRes.status()).toBe(200);
    const session = (await loginRes.json()) as CustomerSession;
    await use(session);
    await request.post('/api/auth/logout', {
      headers: { Authorization: `Bearer ${session.token}` },
    });
  },

  readOnlyAuthedRequest: async ({ playwright, baseURL, readOnlySession }, use) => {
    const context = await playwright.request.newContext({
      baseURL,
      extraHTTPHeaders: {
        Authorization: `Bearer ${readOnlySession.token}`,
      },
    });
    await use(context);
    await context.dispose();
  },

  readOnlyAuthenticatedPage: async ({ page, readOnlySession }, use) => {
    await page.addInitScript((session) => {
      window.localStorage.setItem('energy_portal_session', JSON.stringify(session));
    }, readOnlySession);
    await page.goto('/');
    await waitForDashboardHydrated(page);
    await use(page);
  },
});

export { expect };
