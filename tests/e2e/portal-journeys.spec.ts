import { test, expect } from '../fixtures/portalFixtures';
import { PortalPage } from '../pages/PortalPage';

test.describe('Customer portal E2E & mobile-web journeys', () => {
  test('authenticated dashboard displays account summary and fits viewport without overflow @smoke', async ({
    authenticatedPage,
  }) => {
    const portal = new PortalPage(authenticatedPage);
    await expect(portal.balanceLocator()).toHaveText('£45.00');
    await expect(authenticatedPage.getByTestId('tariff-name')).toHaveText('100% Renewable Fixed 12M');
    await portal.assertNoHorizontalOverflow();
  });

  test('submitting a meter reading updates UI balance and reconciles with REST API ledger', async ({
    authenticatedPage,
    authedRequest,
    customerSession,
  }) => {
    const portal = new PortalPage(authenticatedPage);

    await portal.submitReading({
      fuel: 'electricity',
      valueKwh: '12100',
      readingDate: '2026-11-24',
    });

    await expect(portal.statusBanner()).toContainText('Reading received');
    await expect(portal.balanceLocator()).toHaveText('£89.10');

    // Cross-check UI state against authoritative REST API ledger
    const statementsRes = await authedRequest.get(`/api/accounts/${customerSession.accountId}/statements`);
    expect(statementsRes.status()).toBe(200);
    const ledger = await statementsRes.json();
    expect(ledger.balancePence).toBe(8910);
    expect(ledger.statements).toHaveLength(2);
  });

  test('making a one-off payment decrements UI balance and matches REST API', async ({
    authenticatedPage,
    authedRequest,
    customerSession,
  }) => {
    const portal = new PortalPage(authenticatedPage);

    await portal.submitPayment('20.00');

    await expect(portal.statusBanner()).toContainText('Payment received');
    await expect(portal.balanceLocator()).toHaveText('£25.00');

    const accountRes = await authedRequest.get(`/api/accounts/${customerSession.accountId}`);
    expect((await accountRes.json()).balancePence).toBe(2500);
  });
});
