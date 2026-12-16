import AxeBuilder from '@axe-core/playwright';
import { test, expect, TEST_READING_DATE } from '../fixtures/portalFixtures';
import { VALID_PNG } from '../fixtures/testData';
import { PortalPage } from '../pages/PortalPage';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

async function assertZeroAxeViolations(page: import('@playwright/test').Page, stateName: string) {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  expect(
    results.violations,
    `Expected zero WCAG A/AA violations in state '${stateName}', found: ${JSON.stringify(results.violations, null, 2)}`,
  ).toEqual([]);
}

test.describe('Accessibility (WCAG 2.0/2.1 A & AA — zero waivers)', () => {
  test('S1: Login screen has zero WCAG A/AA violations', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Sign in/i })).toBeVisible();
    await assertZeroAxeViolations(page, 'login');
  });

  test('S2: Authenticated dashboard has zero WCAG A/AA violations', async ({ authenticatedPage }) => {
    await assertZeroAxeViolations(authenticatedPage, 'dashboard');
  });

  test('S3: Meter reading validation error state has zero WCAG A/AA violations', async ({
    authenticatedPage,
  }) => {
    const portal = new PortalPage(authenticatedPage);
    await portal.submitReading({
      fuel: 'electricity',
      valueKwh: '11000',
      readingDate: TEST_READING_DATE,
    });
    await expect(portal.sectionAlert(/Submit a meter reading/i)).toBeVisible();
    await assertZeroAxeViolations(authenticatedPage, 'reading-validation-error');
  });

  test('S4: Successful meter reading and statement update state has zero WCAG A/AA violations', async ({
    authenticatedPage,
  }) => {
    const portal = new PortalPage(authenticatedPage);
    await portal.submitReading({
      fuel: 'electricity',
      valueKwh: '12100',
      readingDate: TEST_READING_DATE,
    });
    await expect(portal.sectionStatus(/Submit a meter reading/i)).toBeVisible();
    await assertZeroAxeViolations(authenticatedPage, 'reading-success');
  });

  test('S5: Downstream fault alert state has zero WCAG A/AA violations', async ({
    authenticatedPage,
    faultController,
  }) => {
    await faultController.inject({
      target: 'billing-sync',
      mode: 'http-503',
      remainingHits: 1,
    });
    const portal = new PortalPage(authenticatedPage);
    await portal.submitReading({
      fuel: 'electricity',
      valueKwh: '12100',
      readingDate: TEST_READING_DATE,
    });
    await expect(portal.sectionAlert(/Submit a meter reading/i)).toBeVisible();
    await assertZeroAxeViolations(authenticatedPage, 'downstream-fault-alert');
  });

  test('S6: Public tariff quote results have zero WCAG A/AA violations', async ({ page }) => {
    const portal = new PortalPage(page);
    await portal.goto();
    await portal.calculateQuote({
      postcode: 'SN15 1GH',
      meterType: 'standard',
      annualKwh: '2900',
    });
    await expect(page.getByTestId('quote-results')).toBeVisible();
    await assertZeroAxeViolations(page, 'public-quote-results');
  });

  test('S7: Solar Export invalid photo alert has zero WCAG A/AA violations', async ({
    authenticatedPage,
  }) => {
    const portal = new PortalPage(authenticatedPage);
    await portal.submitSolarReading({
      quarter: '2026-Q4',
      generationKwh: '4300',
      exportKwh: '1950',
      photo: {
        name: 'spoof.png',
        mimeType: 'image/png',
        buffer: Buffer.from('not a real png'),
      },
    });
    await expect(portal.sectionAlert(/Solar export/i)).toBeVisible();
    await assertZeroAxeViolations(authenticatedPage, 'solar-invalid-photo-alert');
  });

  test('S8: Authenticated Solar Export submission table and Direct Debit update have zero WCAG A/AA violations', async ({
    authenticatedPage,
  }) => {
    const portal = new PortalPage(authenticatedPage);
    await portal.selectUsageGranularity('Week');
    await expect(authenticatedPage.getByTestId('usage-summary')).toContainText('Total (week):');

    await portal.updateDirectDebit('95.00', '14');
    await expect(portal.sectionStatus(/Monthly Direct Debit/i)).toBeVisible();

    await portal.submitSolarReading({
      quarter: '2026-Q4',
      generationKwh: '4300',
      exportKwh: '1950',
      photo: {
        name: 'solar-a11y.png',
        mimeType: 'image/png',
        buffer: VALID_PNG,
      },
    });
    await expect(portal.sectionStatus(/Solar export/i)).toBeVisible();
    await expect(authenticatedPage.getByText('solar-a11y.png')).toBeVisible();

    await assertZeroAxeViolations(authenticatedPage, 'solar-submission-table-and-dd');
  });
});
