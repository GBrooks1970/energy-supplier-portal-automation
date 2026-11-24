import { test, expect } from '../fixtures/portalFixtures';
import { assertMatchesSchema } from '../contracts/openapiValidator';

test.describe('Phase 2 REST API: Quotes, Tariff Switch, Usage Analytics, Direct Debit', () => {
  test('POST /api/quotes returns OpenAPI-conformant regional quotes and rejects invalid postcode', async ({
    request,
  }) => {
    const res = await request.post('/api/quotes', {
      data: { postcode: 'sn15 1gh', meterType: 'smart', annualElectricityKwh: 3200, hasEv: true },
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    assertMatchesSchema('QuoteResponse', body);
    expect(body.postcode).toBe('SN15 1GH');
    expect(body.region).toBe('South West');
    expect(body.quotes).toHaveLength(3);

    const invalidRes = await request.post('/api/quotes', {
      data: { postcode: 'INVALID', meterType: 'smart', annualElectricityKwh: 3200 },
    });
    expect(invalidRes.status()).toBe(422);
    const problem = await invalidRes.json();
    assertMatchesSchema('ProblemDetails', problem);
    expect(problem.errorCode).toBe('INVALID_POSTCODE');
  });

  test('GET /api/accounts/{id}/usage conforms to OpenAPI across day, week, and month', async ({
    authedRequest,
    customerSession,
  }) => {
    for (const granularity of ['day', 'week', 'month'] as const) {
      const res = await authedRequest.get(
        `/api/accounts/${customerSession.accountId}/usage?granularity=${granularity}`,
      );
      expect(res.status()).toBe(200);
      const usage = await res.json();
      assertMatchesSchema('UsageAnalyticsResponse', usage);
      expect(usage.granularity).toBe(granularity);
    }
  });

  test('Direct Debit GET/PUT conforms to OpenAPI and enforces bounds and account isolation', async ({
    authedRequest,
    customerSession,
  }) => {
    const getRes = await authedRequest.get(`/api/accounts/${customerSession.accountId}/direct-debit`);
    expect(getRes.status()).toBe(200);
    assertMatchesSchema('DirectDebitArrangement', await getRes.json());

    const putRes = await authedRequest.put(`/api/accounts/${customerSession.accountId}/direct-debit`, {
      data: { monthlyAmountPence: 9200, collectionDay: 10 },
    });
    expect(putRes.status()).toBe(200);
    const updated = await putRes.json();
    assertMatchesSchema('DirectDebitArrangement', updated);
    expect(updated.monthlyAmountPence).toBe(9200);
    expect(updated.collectionDay).toBe(10);

    const badRes = await authedRequest.put(`/api/accounts/${customerSession.accountId}/direct-debit`, {
      data: { monthlyAmountPence: 500, collectionDay: 10 },
    });
    expect(badRes.status()).toBe(422);

    const forbiddenRes = await authedRequest.get('/api/accounts/GE-100002/direct-debit');
    expect(forbiddenRes.status()).toBe(403);
  });
});
