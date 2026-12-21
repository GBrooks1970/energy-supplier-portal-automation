import { expect, type Locator, type Page } from '@playwright/test';

export class PortalPage {
  constructor(private readonly page: Page) {}

  async goto(): Promise<void> {
    await this.page.goto('/');
  }

  async signIn(email: string, password: string): Promise<void> {
    await this.page.getByLabel('Email address').fill(email);
    await this.page.getByLabel('Password').fill(password);
    await this.page.getByRole('button', { name: 'Sign in' }).click();
  }

  async signOut(): Promise<void> {
    await this.page.getByRole('button', { name: 'Sign out' }).click();
  }

  async submitReading(options: {
    fuel?: 'electricity' | 'gas';
    valueKwh: string;
    readingDate?: string;
    isRollover?: boolean;
  }): Promise<void> {
    if (options.fuel) {
      await this.page.getByLabel('Fuel type').selectOption(options.fuel);
    }
    await this.page.getByLabel('Meter reading (kWh)').fill(options.valueKwh);
    if (options.readingDate) {
      await this.page.getByLabel('Reading date').fill(options.readingDate);
    }
    const rollover = this.page.getByLabel('Verified meter rollover (5- or 6-digit dial)');
    if (options.isRollover) {
      await rollover.check();
    } else if (await rollover.isChecked()) {
      await rollover.uncheck();
    }
    await this.page.getByRole('button', { name: 'Submit reading' }).click();
  }

  async submitPayment(amountPounds: string, token = 'tok_visa_4242'): Promise<void> {
    await this.page.getByLabel('Payment amount (£)').fill(amountPounds);
    await this.page.getByLabel('Payment card token').fill(token);
    await this.page.getByRole('button', { name: 'Pay now' }).click();
  }

  async calculateQuote(options: {
    postcode: string;
    meterType: 'standard' | 'economy7' | 'smart';
    annualKwh: string;
  }): Promise<void> {
    await this.page.getByLabel('UK Postcode').fill(options.postcode);
    await this.page.getByLabel('Meter type').selectOption(options.meterType);
    await this.page.getByLabel('Estimated annual electricity (kWh)').fill(options.annualKwh);
    await this.page.getByRole('button', { name: 'Calculate quotes' }).click();
  }

  async selectUsageGranularity(granularity: 'Day' | 'Week' | 'Month'): Promise<void> {
    await this.page.getByRole('button', { name: granularity, exact: true }).click();
  }

  async updateDirectDebit(monthlyPounds: string, collectionDay: string): Promise<void> {
    await this.page.getByLabel('Monthly Direct Debit (£)').fill(monthlyPounds);
    await this.page.getByLabel('Collection day (1–28)').fill(collectionDay);
    await this.page.getByRole('button', { name: 'Update Direct Debit' }).click();
  }

  async submitSolarReading(options: {
    quarter: string;
    generationKwh: string;
    exportKwh: string;
    photo: { name: string; mimeType: string; buffer: Buffer };
  }): Promise<void> {
    await this.page.getByLabel('FiT quarter').fill(options.quarter);
    await this.page.getByLabel('Generation reading (kWh)').fill(options.generationKwh);
    await this.page.getByLabel('Export reading (kWh)').fill(options.exportKwh);
    await this.page.getByLabel('Meter photo (PNG, JPEG, or WebP)').setInputFiles(options.photo);
    await this.page.getByRole('button', { name: 'Submit solar reading' }).click();
  }

  section(headingName: string | RegExp): Locator {
    return this.page.locator('section.card', {
      has: this.page.getByRole('heading', { name: headingName }),
    });
  }

  sectionStatus(headingName: string | RegExp): Locator {
    return this.section(headingName).getByRole('status');
  }

  sectionAlert(headingName: string | RegExp): Locator {
    return this.section(headingName).getByRole('alert');
  }

  balanceLocator(): Locator {
    return this.page.getByTestId('current-balance');
  }

  statusBanner(): Locator {
    return this.page.getByRole('status');
  }

  alertBanner(): Locator {
    return this.page.getByRole('alert');
  }

  async assertNoHorizontalOverflow(): Promise<void> {
    const overflow = await this.page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
  }
}
