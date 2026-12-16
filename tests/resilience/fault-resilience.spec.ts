import { test, expect, TEST_READING_DATE } from '../fixtures/portalFixtures';
import { PortalPage } from '../pages/PortalPage';

test.describe('Resilience & controllable fault injection', () => {
  test('billing-sync 503 preserves entered reading and succeeds cleanly on retry', async ({
    authenticatedPage,
    authedRequest,
    customerSession,
    faultController,
  }) => {
    const portal = new PortalPage(authenticatedPage);

    await faultController.inject({
      target: 'billing-sync',
      mode: 'http-503',
      remainingHits: 1,
    });

    await portal.submitReading({
      fuel: 'electricity',
      valueKwh: '12100',
      readingDate: TEST_READING_DATE,
    });

    // Friendly error banner shown, entered value preserved, ledger untouched
    await expect(portal.sectionAlert(/Submit a meter reading/i)).toContainText(/503 outage|billing-sync/i);
    await expect(authenticatedPage.getByLabel('Meter reading (kWh)')).toHaveValue('12100');
    const balanceDuringOutage = await (
      await authedRequest.get(`/api/accounts/${customerSession.accountId}`)
    ).json();
    expect(balanceDuringOutage.balancePence).toBe(4500);

    // Fault auto-cleared after 1 hit — clicking Submit again succeeds cleanly
    await authenticatedPage.getByRole('button', { name: 'Submit reading' }).click();
    await expect(portal.sectionStatus(/Submit a meter reading/i)).toContainText('Reading received');
    await expect(portal.balanceLocator()).toHaveText('£89.10');
  });

  test('payment-gateway timeout leaves balance unchanged and retry succeeds without double-charge', async ({
    authenticatedPage,
    authedRequest,
    customerSession,
    faultController,
  }) => {
    const portal = new PortalPage(authenticatedPage);

    await faultController.inject({
      target: 'payment-gateway',
      mode: 'timeout',
      delayMs: 100,
      remainingHits: 1,
    });

    await portal.submitPayment('20.00');
    await expect(portal.sectionAlert(/Make a one-off payment/i)).toContainText(/timed out|No account changes/i);

    const balanceAfterTimeout = await (
      await authedRequest.get(`/api/accounts/${customerSession.accountId}`)
    ).json();
    expect(balanceAfterTimeout.balancePence).toBe(4500);

    // Retry after fault clears
    await authenticatedPage.getByRole('button', { name: 'Pay now' }).click();
    await expect(portal.sectionStatus(/Make a one-off payment/i)).toContainText('Payment received');
    await expect(portal.balanceLocator()).toHaveText('£25.00');
  });

  test('tariff-lookup malformed-json emits genuinely unparseable 502 JSON and degrades dashboard gracefully', async ({
    page,
    authedRequest,
    customerSession,
    faultController,
  }) => {
    // 1. Prove the API returns genuinely unparseable truncated JSON (JSON.parse MUST throw SyntaxError)
    await faultController.inject({
      target: 'tariff-lookup',
      mode: 'malformed-json',
      remainingHits: 1,
    });
    const rawRes = await authedRequest.get(`/api/accounts/${customerSession.accountId}`);
    expect(rawRes.status()).toBe(502);
    expect(rawRes.headers()['content-type']).toContain('application/json');
    const rawBody = await rawRes.text();
    expect(() => JSON.parse(rawBody)).toThrow(SyntaxError);

    // 2. Re-inject for SPA load and prove safe fallback banner while healthy panels (RD-001) still render
    await faultController.inject({
      target: 'tariff-lookup',
      mode: 'malformed-json',
      remainingHits: 1,
    });

    await page.addInitScript((session) => {
      window.localStorage.setItem('energy_portal_session', JSON.stringify(session));
    }, customerSession);
    await page.goto('/');

    const portal = new PortalPage(page);
    await expect(portal.sectionAlert(/Account overview/i)).toContainText(/malformed|unavailable/i);
    await expect(page.getByRole('heading', { name: 'Meter reading history' })).toBeVisible();
    await expect(page.getByText('RD-001')).toBeVisible();
  });

  test('browser network drop preserves form state and recovers when connection returns', async ({
    authenticatedPage,
  }) => {
    const portal = new PortalPage(authenticatedPage);

    await authenticatedPage.route('**/api/accounts/*/readings', (route) => {
      if (route.request().method() === 'POST') {
        return route.abort('internetdisconnected');
      }
      return route.continue();
    });

    await portal.submitReading({
      fuel: 'electricity',
      valueKwh: '12050',
      readingDate: TEST_READING_DATE,
    });

    await expect(portal.sectionAlert(/Submit a meter reading/i)).toContainText(/Network connection lost/i);
    await expect(authenticatedPage.getByLabel('Meter reading (kWh)')).toHaveValue('12050');

    await authenticatedPage.unroute('**/api/accounts/*/readings');
    await authenticatedPage.getByRole('button', { name: 'Submit reading' }).click();
    await expect(portal.sectionStatus(/Submit a meter reading/i)).toContainText('Reading received');
  });
});
