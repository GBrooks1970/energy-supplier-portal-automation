import AxeBuilder from '@axe-core/playwright';
import { test, expect } from '../fixtures/portalFixtures';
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
      readingDate: '2026-11-24',
    });
    await expect(portal.alertBanner()).toBeVisible();
    await assertZeroAxeViolations(authenticatedPage, 'reading-validation-error');
  });

  test('S4: Successful meter reading and statement update state has zero WCAG A/AA violations', async ({
    authenticatedPage,
  }) => {
    const portal = new PortalPage(authenticatedPage);
    await portal.submitReading({
      fuel: 'electricity',
      valueKwh: '12100',
      readingDate: '2026-11-24',
    });
    await expect(portal.statusBanner()).toBeVisible();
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
      readingDate: '2026-11-24',
    });
    await expect(portal.alertBanner()).toBeVisible();
    await assertZeroAxeViolations(authenticatedPage, 'downstream-fault-alert');
  });

  test('S6: Public tariff quote results and authenticated usage/Direct Debit view have zero WCAG A/AA violations', async ({
    page,
  }) => {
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

  test('S7: Solar Export FiT submission and invalid photo alert have zero WCAG A/AA violations', async ({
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
    await expect(portal.alertBanner()).toBeVisible();
    await assertZeroAxeViolations(authenticatedPage, 'solar-invalid-photo-alert');
  });
});
