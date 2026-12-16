import {
  test,
  expect,
  ALICE_CREDENTIALS,
  BOB_CREDENTIALS,
  TEST_READING_DATE,
} from '../fixtures/portalFixtures';
import { VALID_PNG } from '../fixtures/testData';
import { PortalPage } from '../pages/PortalPage';

test.describe('Customer portal E2E & mobile-web journeys', () => {
  test('authenticated dashboard displays account summary without resetting state and fits viewport @smoke', async ({
    readOnlyAuthenticatedPage,
  }) => {
    const portal = new PortalPage(readOnlyAuthenticatedPage);
    await expect(portal.balanceLocator()).toHaveText(/^-?£\d+\.\d{2}$/);
    await expect(readOnlyAuthenticatedPage.getByTestId('tariff-name')).not.toHaveText('Unavailable');
    await portal.assertNoHorizontalOverflow();
  });

  test('UI sign-in, Alice to Bob sign-out isolation, and server token revocation', async ({
    page,
    request,
  }) => {
    await request.post('/api/test/reset');
    const portal = new PortalPage(page);
    await portal.goto();

    // Invalid password displays accessible alert
    await portal.signIn(ALICE_CREDENTIALS.email, 'WrongPassword!');
    await expect(portal.sectionAlert(/Sign in to your energy account/i)).toContainText(/Invalid email or password/i);

    // Valid Alice sign-in
    await portal.signIn(ALICE_CREDENTIALS.email, ALICE_CREDENTIALS.password);
    await expect(page.getByRole('heading', { name: /Account overview — Alice Green/i })).toBeVisible();
    await expect(page.getByTestId('solar-summary')).toContainText(ALICE_CREDENTIALS.fitReference);

    const aliceToken = await page.evaluate(() => {
      const raw = window.localStorage.getItem('energy_portal_session');
      return raw ? (JSON.parse(raw) as { token: string }).token : '';
    });
    expect(aliceToken.length).toBeGreaterThan(10);

    // Sign out revokes Alice's token server-side
    const logoutPromise = page.waitForResponse((res) => res.url().endsWith('/api/auth/logout'));
    await portal.signOut();
    const logoutRes = await logoutPromise;
    expect(logoutRes.status()).toBe(204);

    const revokedCheck = await request.get(`/api/accounts/${ALICE_CREDENTIALS.accountId}`, {
      headers: { Authorization: `Bearer ${aliceToken}` },
    });
    expect(revokedCheck.status()).toBe(401);

    // Sign in as Bob: zero Alice FiT or banner leakage; Bob gets his own dynamic solar defaults (1000+100 / 400+50)
    await portal.signIn(BOB_CREDENTIALS.email, BOB_CREDENTIALS.password);
    await expect(page.getByRole('heading', { name: /Account overview — Bob Wind/i })).toBeVisible();
    await expect(page.getByTestId('solar-summary')).toContainText(BOB_CREDENTIALS.fitReference);
    await expect(page.getByTestId('solar-summary')).not.toContainText(ALICE_CREDENTIALS.fitReference);
    await expect(page.getByLabel('Generation reading (kWh)')).toHaveValue('1100');
    await expect(page.getByLabel('Export reading (kWh)')).toHaveValue('450');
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
      readingDate: TEST_READING_DATE,
    });

    await expect(portal.sectionStatus(/Submit a meter reading/i)).toContainText('Reading received');
    await expect(portal.balanceLocator()).toHaveText('£89.10');

    // Cross-check UI state against authoritative REST API ledger
    const statementsRes = await authedRequest.get(`/api/accounts/${customerSession.accountId}/statements`);
    expect(statementsRes.status()).toBe(200);
    const ledger = await statementsRes.json();
    expect(ledger.balancePence).toBe(8910);
    expect(ledger.statements).toHaveLength(2);
  });

  test('making a one-off payment decrements UI balance and supports credit (-£) formatting and UI rollover', async ({
    authenticatedPage,
    authedRequest,
    customerSession,
  }) => {
    const portal = new PortalPage(authenticatedPage);

    await portal.submitPayment('20.00');
    await expect(portal.sectionStatus(/Make a one-off payment/i)).toContainText('Payment received');
    await expect(portal.balanceLocator()).toHaveText('£25.00');

    const accountRes = await authedRequest.get(`/api/accounts/${customerSession.accountId}`);
    expect((await accountRes.json()).balancePence).toBe(2500);

    // Overpay to verify negative credit balance formatting (-£15.00)
    await portal.submitPayment('40.00');
    await expect(portal.balanceLocator()).toHaveText('-£15.00');

    // Exercise 5-digit meter rollover checkbox via UI
    await portal.submitReading({
      fuel: 'electricity',
      valueKwh: '99950',
      readingDate: '2026-11-20',
    });
    await expect(portal.sectionStatus(/Submit a meter reading/i)).toContainText('99950 kWh');

    await portal.submitReading({
      fuel: 'electricity',
      valueKwh: '50',
      readingDate: TEST_READING_DATE,
      isRollover: true,
    });
    await expect(portal.sectionStatus(/Submit a meter reading/i)).toContainText('50 kWh');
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

  test('usage tab issues exactly 1 request, preserves unsaved Direct Debit edits, and guards NaN inputs', async ({
    authenticatedPage,
  }) => {
    const portal = new PortalPage(authenticatedPage);
    await authenticatedPage.waitForLoadState('networkidle');

    // Edit Direct Debit input without saving
    const ddAmountInput = authenticatedPage.getByLabel('Monthly Direct Debit (£)');
    await ddAmountInput.fill('99.00');

    const apiRequests: string[] = [];
    const listener = (req: import('@playwright/test').Request) => {
      if (req.url().includes('/api/accounts/')) {
        apiRequests.push(`${req.method()} ${new URL(req.url()).pathname}${new URL(req.url()).search}`);
      }
    };
    authenticatedPage.on('request', listener);

    await portal.selectUsageGranularity('Week');
    await expect(authenticatedPage.getByTestId('usage-summary')).toContainText('Total (week):');
    authenticatedPage.off('request', listener);

    expect(apiRequests).toHaveLength(1);
    expect(apiRequests[0]).toContain('/usage?granularity=week');
    await expect(ddAmountInput).toHaveValue('99.00');

    // Clearing Direct Debit triggers client-side NaN guard without sending PUT
    const ddPutRequests: string[] = [];
    authenticatedPage.on('request', (req) => {
      if (req.method() === 'PUT' && req.url().includes('/direct-debit')) {
        ddPutRequests.push(req.url());
      }
    });
    await ddAmountInput.fill('');
    await authenticatedPage.getByRole('button', { name: 'Update Direct Debit' }).click();
    await expect(portal.sectionAlert(/Monthly Direct Debit/i)).toContainText(/Enter a valid monthly Direct Debit amount/i);
    expect(ddPutRequests).toHaveLength(0);
  });

  test('authenticated customer switches tariff with regional parity, inspects usage, and updates Direct Debit', async ({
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
    await expect(portal.sectionStatus(/Monthly Direct Debit/i)).toContainText('£95.00/month on day 14');
    const ddRes = await authedRequest.get(`/api/accounts/${customerSession.accountId}/direct-debit`);
    expect((await ddRes.json()).monthlyAmountPence).toBe(9500);

    // Calculate South West quote and switch tariff to Smart EV Renewable (60p/day standing charge, 9p off-peak)
    await portal.calculateQuote({
      postcode: 'SN15 1GH',
      meterType: 'smart',
      annualKwh: '3200',
    });
    await authenticatedPage.getByRole('button', { name: 'Switch to Smart EV Renewable' }).click();
    await expect(authenticatedPage.getByTestId('tariff-name')).toHaveText('Smart EV Renewable');
    await expect(authenticatedPage.getByTestId('tariff-rates')).toContainText('9p off-peak · 60p/day');

    const acctRes = await authedRequest.get(`/api/accounts/${customerSession.accountId}`);
    const acct = await acctRes.json();
    expect(acct.tariffName).toBe('Smart EV Renewable');
    expect(acct.standingChargePencePerDay).toBe(60);
    expect(acct.offPeakRatePence).toBe(9);
    await portal.assertNoHorizontalOverflow();
  });

  test('customer submits quarterly solar FiT reading with meter photo and reconciles credit balance', async ({
    authenticatedPage,
    authedRequest,
    customerSession,
  }) => {
    const portal = new PortalPage(authenticatedPage);

    await portal.submitSolarReading({
      quarter: '2026-Q4',
      generationKwh: '4300',
      exportKwh: '1950',
      photo: {
        name: 'solar-q4.png',
        mimeType: 'image/png',
        buffer: VALID_PNG,
      },
    });

    await expect(portal.sectionStatus(/Solar export/i)).toContainText('£14.50 credit applied');
    await expect(portal.balanceLocator()).toHaveText('£30.50');
    await expect(authenticatedPage.getByText('solar-q4.png')).toBeVisible();

    const acctRes = await authedRequest.get(`/api/accounts/${customerSession.accountId}`);
    expect((await acctRes.json()).balancePence).toBe(3050);
    await portal.assertNoHorizontalOverflow();
  });
});
