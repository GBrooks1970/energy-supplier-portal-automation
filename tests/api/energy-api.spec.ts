import { test, expect, ALICE_CREDENTIALS } from '../fixtures/portalFixtures';
import { assertMatchesSchema } from '../contracts/openapiValidator';

test.describe('Energy Portal REST API & OpenAPI 3.1 contract', () => {
  test('account, readings, and statements conform to OpenAPI schemas @smoke', async ({
    authedRequest,
    customerSession,
  }) => {
    const accountRes = await authedRequest.get(`/api/accounts/${customerSession.accountId}`);
    expect(accountRes.status()).toBe(200);
    const account = await accountRes.json();
    assertMatchesSchema('AccountSummary', account);
    expect(account.balancePence).toBe(4500);

    const readingsRes = await authedRequest.get(`/api/accounts/${customerSession.accountId}/readings`);
    expect(readingsRes.status()).toBe(200);
    assertMatchesSchema('ReadingListResponse', await readingsRes.json());

    const statementsRes = await authedRequest.get(`/api/accounts/${customerSession.accountId}/statements`);
    expect(statementsRes.status()).toBe(200);
    assertMatchesSchema('StatementListResponse', await statementsRes.json());
  });

  test('rejects reading lower than previous and future dates with 422 ProblemDetails', async ({
    authedRequest,
    customerSession,
  }) => {
    const lowRes = await authedRequest.post(`/api/accounts/${customerSession.accountId}/readings`, {
      data: { fuel: 'electricity', valueKwh: 11999, readingDate: '2026-11-24' },
    });
    expect(lowRes.status()).toBe(422);
    const lowProblem = await lowRes.json();
    assertMatchesSchema('ProblemDetails', lowProblem);
    expect(lowProblem.errorCode).toBe('READING_TOO_LOW');

    const futureRes = await authedRequest.post(`/api/accounts/${customerSession.accountId}/readings`, {
      data: { fuel: 'electricity', valueKwh: 12500, readingDate: '2099-01-01' },
    });
    expect(futureRes.status()).toBe(422);
    const futureProblem = await futureRes.json();
    assertMatchesSchema('ProblemDetails', futureProblem);
    expect(futureProblem.errorCode).toBe('FUTURE_DATE_NOT_ALLOWED');
  });

  test('enforces cross-account authorisation isolation (403 Forbidden)', async ({ authedRequest }) => {
    const otherAccount = await authedRequest.get('/api/accounts/GE-100002');
    expect(otherAccount.status()).toBe(403);
    assertMatchesSchema('ProblemDetails', await otherAccount.json());

    const otherReadingPost = await authedRequest.post('/api/accounts/GE-100002/readings', {
      data: { fuel: 'electricity', valueKwh: 6000, readingDate: '2026-11-24' },
    });
    expect(otherReadingPost.status()).toBe(403);
  });

  test('honours Idempotency-Key and reconciles integer-pence billing and payment', async ({
    authedRequest,
    customerSession,
  }) => {
    const headers = { 'Idempotency-Key': 'api-idem-reading-001' };
    const payload = { fuel: 'electricity', valueKwh: 12100, readingDate: '2026-11-24' };

    const first = await authedRequest.post(`/api/accounts/${customerSession.accountId}/readings`, {
      headers,
      data: payload,
    });
    expect(first.status()).toBe(201);
    const reading1 = await first.json();
    assertMatchesSchema('MeterReading', reading1);

    const duplicate = await authedRequest.post(`/api/accounts/${customerSession.accountId}/readings`, {
      headers,
      data: payload,
    });
    expect(duplicate.status()).toBe(201);
    expect((await duplicate.json()).readingId).toBe(reading1.readingId);

    // 100 kWh * 24p = 2400p + 30 days * 60p = 1800p => 4200p + 210p VAT = 4410p; 4500 + 4410 = 8910p
    const statements = await (
      await authedRequest.get(`/api/accounts/${customerSession.accountId}/statements`)
    ).json();
    expect(statements.balancePence).toBe(8910);

    const paymentRes = await authedRequest.post(`/api/accounts/${customerSession.accountId}/payments`, {
      headers: { 'Idempotency-Key': 'api-idem-pay-001' },
      data: { amountPence: 3910, paymentToken: 'tok_visa_4242' },
    });
    expect(paymentRes.status()).toBe(201);
    const receipt = await paymentRes.json();
    assertMatchesSchema('PaymentReceipt', receipt);
    expect(receipt.newBalancePence).toBe(5000);
  });

  test('rejects unauthenticated requests with 401', async ({ request }) => {
    const res = await request.get(`/api/accounts/${ALICE_CREDENTIALS.accountId}`);
    expect(res.status()).toBe(401);
    assertMatchesSchema('ProblemDetails', await res.json());
  });
});
