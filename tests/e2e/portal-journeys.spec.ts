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

  test('public visitor calculates UK renewable tariff quotes without signing in', async ({ page }) => {
    const portal = new PortalPage(page);
    await portal.goto();

    await portal.calculateQuote({
      postcode: 'SN15 1GH',
      meterType: 'smart',
      annualKwh: '3200',
    });

    const results = page.getByTestId('quote-results');
    await expect(results).toContainText('South West region');
    await expect(results).toContainText('Smart EV Renewable');
    await expect(results).toContainText('Heat Pump Renewable');
    await portal.assertNoHorizontalOverflow();
  });

  test('authenticated customer switches tariff, inspects usage analytics, and updates Direct Debit', async ({
    authenticatedPage,
    authedRequest,
    customerSession,
  }) => {
    const portal = new PortalPage(authenticatedPage);

    // Switch Smart Usage Analytics granularity Day -> Week -> Month
    await portal.selectUsageGranularity('Week');
    await expect(authenticatedPage.getByTestId('usage-summary')).toContainText('Total (week):');
    await portal.selectUsageGranularity('Month');
    await expect(authenticatedPage.getByTestId('usage-summary')).toContainText('Total (month):');

    // Update Direct Debit and verify via REST API
    await portal.updateDirectDebit('95.00', '14');
    await expect(authenticatedPage.getByRole('status')).toContainText('£95.00/month on day 14');
    const ddRes = await authedRequest.get(`/api/accounts/${customerSession.accountId}/direct-debit`);
    expect((await ddRes.json()).monthlyAmountPence).toBe(9500);

    // Calculate quote and switch tariff to Smart EV Renewable
    await portal.calculateQuote({
      postcode: 'SN15 1GH',
      meterType: 'smart',
      annualKwh: '3200',
    });
    await authenticatedPage.getByRole('button', { name: 'Switch to Smart EV Renewable' }).click();
    await expect(authenticatedPage.getByTestId('tariff-name')).toHaveText('Smart EV Renewable');

    const acctRes = await authedRequest.get(`/api/accounts/${customerSession.accountId}`);
    expect((await acctRes.json()).tariffName).toBe('Smart EV Renewable');
    await portal.assertNoHorizontalOverflow();
  });
});
