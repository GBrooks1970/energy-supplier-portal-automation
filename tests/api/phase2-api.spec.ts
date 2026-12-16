import { test, expect, BOB_CREDENTIALS } from '../fixtures/portalFixtures';
import { assertMatchesOperationResponse, assertMatchesSchema } from '../contracts/openapiValidator';

test.describe('Phase 2 REST API: Quotes, Tariff Switch, Usage Analytics, Direct Debit', () => {
  test('POST /api/quotes returns OpenAPI-conformant regional quotes and rejects invalid postcode', async ({
    request,
  }) => {
    const quoteReq = { postcode: 'sn15 1gh', meterType: 'smart', annualElectricityKwh: 3200 };
    assertMatchesSchema('QuoteRequest', quoteReq);

    const res = await request.post('/api/quotes', { data: quoteReq });
    expect(res.status()).toBe(200);
    const body = await res.json();
    assertMatchesOperationResponse('post', '/api/quotes', res.status(), res.headers()['content-type'], body);
    expect(body.postcode).toBe('SN15 1GH');
    expect(body.region).toBe('South West');
    expect(body.quotes).toHaveLength(3);

    const invalidRes = await request.post('/api/quotes', {
      data: { postcode: 'INVALID', meterType: 'smart', annualElectricityKwh: 3200 },
    });
    expect(invalidRes.status()).toBe(422);
    const problem = await invalidRes.json();
    assertMatchesOperationResponse('post', '/api/quotes', invalidRes.status(), invalidRes.headers()['content-type'], problem);
    expect(problem.errorCode).toBe('INVALID_POSTCODE');
  });

  test('POST /api/accounts/{id}/tariff-switch conforms to OpenAPI and preserves regional standing charge & off-peak rate', async ({
    authedRequest,
    customerSession,
    request,
  }) => {
    const switchPayload = { tariffCode: 'SMART_EV_RENEWABLE', postcode: 'SN15 1GH' };
    assertMatchesSchema('TariffSwitchRequest', switchPayload);

    const swRes = await authedRequest.post(`/api/accounts/${customerSession.accountId}/tariff-switch`, {
      data: switchPayload,
    });
    expect(swRes.status()).toBe(200);
    const updatedSw = await swRes.json();
    assertMatchesOperationResponse(
      'post',
      '/api/accounts/{accountId}/tariff-switch',
      swRes.status(),
      swRes.headers()['content-type'],
      updatedSw,
    );
    expect(updatedSw.tariffName).toBe('Smart EV Renewable');
    expect(updatedSw.unitRatePence).toBe(26);
    expect(updatedSw.offPeakRatePence).toBe(9);
    expect(updatedSw.standingChargePencePerDay).toBe(60); // 58 + 2 South West

    const londonRes = await authedRequest.post(`/api/accounts/${customerSession.accountId}/tariff-switch`, {
      data: { tariffCode: 'SMART_EV_RENEWABLE', postcode: 'SW1A 1AA' },
    });
    expect(londonRes.status()).toBe(200);
    const updatedLondon = await londonRes.json();
    expect(updatedLondon.standingChargePencePerDay).toBe(55); // 58 - 3 London
    expect(updatedLondon.offPeakRatePence).toBe(9);

    const invalidPostcodeRes = await authedRequest.post(
      `/api/accounts/${customerSession.accountId}/tariff-switch`,
      { data: { tariffCode: 'RENEWABLE_FIXED_12M', postcode: 'BAD-CODE' } },
    );
    expect(invalidPostcodeRes.status()).toBe(422);
    const postcodeProblem = await invalidPostcodeRes.json();
    assertMatchesOperationResponse(
      'post',
      '/api/accounts/{accountId}/tariff-switch',
      invalidPostcodeRes.status(),
      invalidPostcodeRes.headers()['content-type'],
      postcodeProblem,
    );
    expect(postcodeProblem.errorCode).toBe('INVALID_POSTCODE');

    // Non-smart customer (Bob) rejected with 422 SMART_METER_REQUIRED
    const bobLogin = await request.post('/api/auth/login', {
      data: { email: BOB_CREDENTIALS.email, password: BOB_CREDENTIALS.password },
    });
    const bobSession = await bobLogin.json();
    const bobSwitch = await request.post(`/api/accounts/${bobSession.accountId}/tariff-switch`, {
      headers: { Authorization: `Bearer ${bobSession.token}` },
      data: { tariffCode: 'SMART_EV_RENEWABLE' },
    });
    expect(bobSwitch.status()).toBe(422);
    const bobProblem = await bobSwitch.json();
    assertMatchesOperationResponse(
      'post',
      '/api/accounts/{accountId}/tariff-switch',
      bobSwitch.status(),
      bobSwitch.headers()['content-type'],
      bobProblem,
    );
    expect(bobProblem.errorCode).toBe('SMART_METER_REQUIRED');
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
      assertMatchesOperationResponse(
        'get',
        '/api/accounts/{accountId}/usage',
        res.status(),
        res.headers()['content-type'],
        usage,
      );
      expect(usage.granularity).toBe(granularity);
    }

    const badRes = await authedRequest.get(`/api/accounts/${customerSession.accountId}/usage?granularity=decade`);
    expect(badRes.status()).toBe(422);
    assertMatchesOperationResponse(
      'get',
      '/api/accounts/{accountId}/usage',
      badRes.status(),
      badRes.headers()['content-type'],
      await badRes.json(),
    );
  });

  test('Direct Debit GET/PUT conforms to OpenAPI and enforces bounds and account isolation', async ({
    authedRequest,
    customerSession,
  }) => {
    const getRes = await authedRequest.get(`/api/accounts/${customerSession.accountId}/direct-debit`);
    expect(getRes.status()).toBe(200);
    assertMatchesOperationResponse(
      'get',
      '/api/accounts/{accountId}/direct-debit',
      getRes.status(),
      getRes.headers()['content-type'],
      await getRes.json(),
    );

    const updateBody = { monthlyAmountPence: 9200, collectionDay: 10 };
    assertMatchesSchema('UpdateDirectDebitRequest', updateBody);
    const putRes = await authedRequest.put(`/api/accounts/${customerSession.accountId}/direct-debit`, {
      data: updateBody,
    });
    expect(putRes.status()).toBe(200);
    const updated = await putRes.json();
    assertMatchesOperationResponse(
      'put',
      '/api/accounts/{accountId}/direct-debit',
      putRes.status(),
      putRes.headers()['content-type'],
      updated,
    );
    expect(updated.monthlyAmountPence).toBe(9200);
    expect(updated.collectionDay).toBe(10);

    const badRes = await authedRequest.put(`/api/accounts/${customerSession.accountId}/direct-debit`, {
      data: { monthlyAmountPence: 500, collectionDay: 10 },
    });
    expect(badRes.status()).toBe(422);
    assertMatchesOperationResponse(
      'put',
      '/api/accounts/{accountId}/direct-debit',
      badRes.status(),
      badRes.headers()['content-type'],
      await badRes.json(),
    );

    const forbiddenRes = await authedRequest.get('/api/accounts/GE-100002/direct-debit');
    expect(forbiddenRes.status()).toBe(403);
    assertMatchesOperationResponse(
      'get',
      '/api/accounts/{accountId}/direct-debit',
      forbiddenRes.status(),
      forbiddenRes.headers()['content-type'],
      await forbiddenRes.json(),
    );
  });
});
