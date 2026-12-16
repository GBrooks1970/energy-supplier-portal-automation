import { test, expect, ALICE_CREDENTIALS, TEST_READING_DATE } from '../fixtures/portalFixtures';
import { assertMatchesOperationResponse, assertMatchesSchema } from '../contracts/openapiValidator';

test.describe('Energy Portal REST API & OpenAPI 3.1 contract', () => {
  test('account, readings, and statements conform to OpenAPI schemas without resetting state @smoke', async ({
    readOnlyAuthedRequest,
    readOnlySession,
  }) => {
    const accountRes = await readOnlyAuthedRequest.get(`/api/accounts/${readOnlySession.accountId}`);
    expect(accountRes.status()).toBe(200);
    const account = await accountRes.json();
    assertMatchesOperationResponse(
      'get',
      '/api/accounts/{accountId}',
      accountRes.status(),
      accountRes.headers()['content-type'],
      account,
    );
    expect(account.accountId).toBe(readOnlySession.accountId);
    expect(typeof account.balancePence).toBe('number');

    const readingsRes = await readOnlyAuthedRequest.get(`/api/accounts/${readOnlySession.accountId}/readings`);
    expect(readingsRes.status()).toBe(200);
    assertMatchesOperationResponse(
      'get',
      '/api/accounts/{accountId}/readings',
      readingsRes.status(),
      readingsRes.headers()['content-type'],
      await readingsRes.json(),
    );

    const statementsRes = await readOnlyAuthedRequest.get(`/api/accounts/${readOnlySession.accountId}/statements`);
    expect(statementsRes.status()).toBe(200);
    assertMatchesOperationResponse(
      'get',
      '/api/accounts/{accountId}/statements',
      statementsRes.status(),
      statementsRes.headers()['content-type'],
      await statementsRes.json(),
    );
  });

  test('login and logout conform to OpenAPI and revoke bearer tokens server-side', async ({ request }) => {
    const loginPayload = {
      email: ALICE_CREDENTIALS.email,
      password: ALICE_CREDENTIALS.password,
    };
    assertMatchesSchema('LoginRequest', loginPayload);

    const loginRes = await request.post('/api/auth/login', { data: loginPayload });
    expect(loginRes.status()).toBe(200);
    const session = await loginRes.json();
    assertMatchesOperationResponse('post', '/api/auth/login', loginRes.status(), loginRes.headers()['content-type'], session);

    const logoutRes = await request.post('/api/auth/logout', {
      headers: { Authorization: `Bearer ${session.token}` },
    });
    expect(logoutRes.status()).toBe(204);
    assertMatchesOperationResponse('post', '/api/auth/logout', logoutRes.status(), logoutRes.headers()['content-type']);

    const afterLogout = await request.get(`/api/accounts/${session.accountId}`, {
      headers: { Authorization: `Bearer ${session.token}` },
    });
    expect(afterLogout.status()).toBe(401);
    assertMatchesOperationResponse(
      'get',
      '/api/accounts/{accountId}',
      afterLogout.status(),
      afterLogout.headers()['content-type'],
      await afterLogout.json(),
    );
  });

  test('rejects lower, backdated, and future readings with 422 ProblemDetails', async ({
    authedRequest,
    customerSession,
  }) => {
    const lowRes = await authedRequest.post(`/api/accounts/${customerSession.accountId}/readings`, {
      data: { fuel: 'electricity', valueKwh: 11999, readingDate: TEST_READING_DATE },
    });
    expect(lowRes.status()).toBe(422);
    const lowProblem = await lowRes.json();
    assertMatchesOperationResponse(
      'post',
      '/api/accounts/{accountId}/readings',
      lowRes.status(),
      lowRes.headers()['content-type'],
      lowProblem,
    );
    expect(lowProblem.errorCode).toBe('READING_TOO_LOW');

    const backdatedRes = await authedRequest.post(`/api/accounts/${customerSession.accountId}/readings`, {
      data: { fuel: 'electricity', valueKwh: 12100, readingDate: '2026-10-20' },
    });
    expect(backdatedRes.status()).toBe(422);
    const backdatedProblem = await backdatedRes.json();
    assertMatchesOperationResponse(
      'post',
      '/api/accounts/{accountId}/readings',
      backdatedRes.status(),
      backdatedRes.headers()['content-type'],
      backdatedProblem,
    );
    expect(backdatedProblem.errorCode).toBe('READING_DATE_BEFORE_PREVIOUS');

    const futureRes = await authedRequest.post(`/api/accounts/${customerSession.accountId}/readings`, {
      data: { fuel: 'electricity', valueKwh: 12500, readingDate: '2099-01-01' },
    });
    expect(futureRes.status()).toBe(422);
    const futureProblem = await futureRes.json();
    assertMatchesOperationResponse(
      'post',
      '/api/accounts/{accountId}/readings',
      futureRes.status(),
      futureRes.headers()['content-type'],
      futureProblem,
    );
    expect(futureProblem.errorCode).toBe('FUTURE_DATE_NOT_ALLOWED');
  });

  test('supports gas readings and 6-digit meter rollover without HTTP 500', async ({
    authedRequest,
    customerSession,
  }) => {
    const gasRes = await authedRequest.post(`/api/accounts/${customerSession.accountId}/readings`, {
      data: { fuel: 'gas', valueKwh: 8500, readingDate: TEST_READING_DATE },
    });
    expect(gasRes.status()).toBe(201);
    const gasReading = await gasRes.json();
    assertMatchesOperationResponse(
      'post',
      '/api/accounts/{accountId}/readings',
      gasRes.status(),
      gasRes.headers()['content-type'],
      gasReading,
    );
    expect(gasReading.fuel).toBe('gas');

    const sixDigitStep = await authedRequest.post(`/api/accounts/${customerSession.accountId}/readings`, {
      data: { fuel: 'electricity', valueKwh: 120000, readingDate: '2026-11-10' },
    });
    expect(sixDigitStep.status()).toBe(201);

    const sixDigitRollover = await authedRequest.post(`/api/accounts/${customerSession.accountId}/readings`, {
      data: { fuel: 'electricity', valueKwh: 50, readingDate: TEST_READING_DATE, isRollover: true },
    });
    expect(sixDigitRollover.status()).toBe(201);
    assertMatchesOperationResponse(
      'post',
      '/api/accounts/{accountId}/readings',
      sixDigitRollover.status(),
      sixDigitRollover.headers()['content-type'],
      await sixDigitRollover.json(),
    );

    const statements = await (
      await authedRequest.get(`/api/accounts/${customerSession.accountId}/statements`)
    ).json();
    expect(statements.statements[statements.statements.length - 1].consumptionKwh).toBe(880050);
  });

  test('enforces cross-account authorisation isolation (403 Forbidden) across all account routes', async ({
    authedRequest,
  }) => {
    const otherAccount = await authedRequest.get('/api/accounts/GE-100002');
    expect(otherAccount.status()).toBe(403);
    assertMatchesOperationResponse(
      'get',
      '/api/accounts/{accountId}',
      otherAccount.status(),
      otherAccount.headers()['content-type'],
      await otherAccount.json(),
    );

    const otherReadingPost = await authedRequest.post('/api/accounts/GE-100002/readings', {
      data: { fuel: 'electricity', valueKwh: 6000, readingDate: TEST_READING_DATE },
    });
    expect(otherReadingPost.status()).toBe(403);
    assertMatchesOperationResponse(
      'post',
      '/api/accounts/{accountId}/readings',
      otherReadingPost.status(),
      otherReadingPost.headers()['content-type'],
      await otherReadingPost.json(),
    );

    const otherPayment = await authedRequest.post('/api/accounts/GE-100002/payments', {
      data: { amountPence: 1000, paymentToken: 'tok_visa_4242' },
    });
    expect(otherPayment.status()).toBe(403);
    assertMatchesOperationResponse(
      'post',
      '/api/accounts/{accountId}/payments',
      otherPayment.status(),
      otherPayment.headers()['content-type'],
      await otherPayment.json(),
    );

    const otherSwitch = await authedRequest.post('/api/accounts/GE-100002/tariff-switch', {
      data: { tariffCode: 'RENEWABLE_FIXED_12M' },
    });
    expect(otherSwitch.status()).toBe(403);
    assertMatchesOperationResponse(
      'post',
      '/api/accounts/{accountId}/tariff-switch',
      otherSwitch.status(),
      otherSwitch.headers()['content-type'],
      await otherSwitch.json(),
    );

    const otherUsage = await authedRequest.get('/api/accounts/GE-100002/usage?granularity=day');
    expect(otherUsage.status()).toBe(403);

    const otherDdPut = await authedRequest.put('/api/accounts/GE-100002/direct-debit', {
      data: { monthlyAmountPence: 5000, collectionDay: 10 },
    });
    expect(otherDdPut.status()).toBe(403);
  });

  test('honours Idempotency-Key, rejects payload conflicts with 409, and enforces payment bounds', async ({
    authedRequest,
    customerSession,
  }) => {
    const headers = { 'Idempotency-Key': 'api-idem-reading-001' };
    const payload = { fuel: 'electricity', valueKwh: 12100, readingDate: TEST_READING_DATE };
    assertMatchesSchema('SubmitReadingRequest', payload);

    const first = await authedRequest.post(`/api/accounts/${customerSession.accountId}/readings`, {
      headers,
      data: payload,
    });
    expect(first.status()).toBe(201);
    const reading1 = await first.json();
    assertMatchesOperationResponse(
      'post',
      '/api/accounts/{accountId}/readings',
      first.status(),
      first.headers()['content-type'],
      reading1,
    );

    const duplicate = await authedRequest.post(`/api/accounts/${customerSession.accountId}/readings`, {
      headers,
      data: payload,
    });
    expect(duplicate.status()).toBe(201);
    expect((await duplicate.json()).readingId).toBe(reading1.readingId);

    const conflictReading = await authedRequest.post(`/api/accounts/${customerSession.accountId}/readings`, {
      headers,
      data: { fuel: 'electricity', valueKwh: 12200, readingDate: TEST_READING_DATE },
    });
    expect(conflictReading.status()).toBe(409);
    const conflictReadingBody = await conflictReading.json();
    assertMatchesOperationResponse(
      'post',
      '/api/accounts/{accountId}/readings',
      conflictReading.status(),
      conflictReading.headers()['content-type'],
      conflictReadingBody,
    );
    expect(conflictReadingBody.errorCode).toBe('IDEMPOTENCY_KEY_CONFLICT');

    // 100 kWh * 24p = 2400p + 30 days * 60p = 1800p => 4200p + 210p VAT = 4410p; 4500 + 4410 = 8910p
    const statements = await (
      await authedRequest.get(`/api/accounts/${customerSession.accountId}/statements`)
    ).json();
    expect(statements.balancePence).toBe(8910);

    const lowPay = await authedRequest.post(`/api/accounts/${customerSession.accountId}/payments`, {
      data: { amountPence: 99, paymentToken: 'tok_visa_4242' },
    });
    expect(lowPay.status()).toBe(422);
    expect((await lowPay.json()).errorCode).toBe('INVALID_PAYMENT_AMOUNT');

    const highPay = await authedRequest.post(`/api/accounts/${customerSession.accountId}/payments`, {
      data: { amountPence: 500001, paymentToken: 'tok_visa_4242' },
    });
    expect(highPay.status()).toBe(422);

    const paymentBody = { amountPence: 3910, paymentToken: 'tok_visa_4242' };
    assertMatchesSchema('SubmitPaymentRequest', paymentBody);
    const paymentRes = await authedRequest.post(`/api/accounts/${customerSession.accountId}/payments`, {
      headers: { 'Idempotency-Key': 'api-idem-pay-001' },
      data: paymentBody,
    });
    expect(paymentRes.status()).toBe(201);
    const receipt = await paymentRes.json();
    assertMatchesOperationResponse(
      'post',
      '/api/accounts/{accountId}/payments',
      paymentRes.status(),
      paymentRes.headers()['content-type'],
      receipt,
    );
    expect(receipt.newBalancePence).toBe(5000);

    const conflictPayment = await authedRequest.post(`/api/accounts/${customerSession.accountId}/payments`, {
      headers: { 'Idempotency-Key': 'api-idem-pay-001' },
      data: { amountPence: 4000, paymentToken: 'tok_visa_4242' },
    });
    expect(conflictPayment.status()).toBe(409);
    const conflictPayBody = await conflictPayment.json();
    assertMatchesOperationResponse(
      'post',
      '/api/accounts/{accountId}/payments',
      conflictPayment.status(),
      conflictPayment.headers()['content-type'],
      conflictPayBody,
    );
    expect(conflictPayBody.errorCode).toBe('IDEMPOTENCY_KEY_CONFLICT');
  });

  test('rejects unauthenticated requests with 401', async ({ request }) => {
    const res = await request.get(`/api/accounts/${ALICE_CREDENTIALS.accountId}`);
    expect(res.status()).toBe(401);
    assertMatchesOperationResponse(
      'get',
      '/api/accounts/{accountId}',
      res.status(),
      res.headers()['content-type'],
      await res.json(),
    );
  });
});
