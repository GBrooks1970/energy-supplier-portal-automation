import { test as base, expect, type APIRequestContext, type Page } from '@playwright/test';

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
  faultController: FaultController;
}

export const ALICE_CREDENTIALS = {
  email: 'alice.green@example.uk',
  password: 'GreenEnergy!2026',
  accountId: 'GE-100001',
};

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
    await expect(page.getByRole('heading', { name: /Account overview/i })).toBeVisible();
    await use(page);
  },
});

export { expect };
