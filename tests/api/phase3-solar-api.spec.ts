import { test, expect } from '../fixtures/portalFixtures';
import { VALID_JPEG, VALID_PNG, VALID_PNG_ALT, VALID_WEBP } from '../fixtures/testData';
import { assertMatchesOperationResponse } from '../contracts/openapiValidator';

test.describe('Phase 3 REST API: Solar Export / Feed-in Tariff (FiT) & Photo Validation', () => {
  test('GET solar-export and POST multipart PNG/JPEG/WebP submissions conform to OpenAPI and enforce idempotency 409', async ({
    authedRequest,
    customerSession,
  }) => {
    const summaryRes = await authedRequest.get(`/api/accounts/${customerSession.accountId}/solar-export`);
    expect(summaryRes.status()).toBe(200);
    assertMatchesOperationResponse(
      'get',
      '/api/accounts/{accountId}/solar-export',
      summaryRes.status(),
      summaryRes.headers()['content-type'],
      await summaryRes.json(),
    );

    const submitRes = await authedRequest.post(
      `/api/accounts/${customerSession.accountId}/solar-export/submissions`,
      {
        headers: { 'Idempotency-Key': 'pw-solar-001' },
        multipart: {
          quarter: '2026-Q4',
          generationKwh: '4300',
          exportKwh: '1950',
          meterPhoto: {
            name: 'solar-meter-q4.png',
            mimeType: 'image/png',
            buffer: VALID_PNG,
          },
        },
      },
    );

    expect(submitRes.status()).toBe(201);
    const submission = await submitRes.json();
    assertMatchesOperationResponse(
      'post',
      '/api/accounts/{accountId}/solar-export/submissions',
      submitRes.status(),
      submitRes.headers()['content-type'],
      submission,
    );
    expect(submission.totalCreditPence).toBe(1450);
    expect(submission.newBalancePence).toBe(3050);

    // Reusing Idempotency-Key with a different photo or reading value MUST return 409 Conflict
    const conflictRes = await authedRequest.post(
      `/api/accounts/${customerSession.accountId}/solar-export/submissions`,
      {
        headers: { 'Idempotency-Key': 'pw-solar-001' },
        multipart: {
          quarter: '2026-Q4',
          generationKwh: '4300',
          exportKwh: '1950',
          meterPhoto: {
            name: 'solar-meter-alt.png',
            mimeType: 'image/png',
            buffer: VALID_PNG_ALT,
          },
        },
      },
    );
    expect(conflictRes.status()).toBe(409);
    const conflictBody = await conflictRes.json();
    assertMatchesOperationResponse(
      'post',
      '/api/accounts/{accountId}/solar-export/submissions',
      conflictRes.status(),
      conflictRes.headers()['content-type'],
      conflictBody,
    );
    expect(conflictBody.errorCode).toBe('IDEMPOTENCY_KEY_CONFLICT');

    // Also verify JPEG and WebP uploads conform cleanly
    const jpegRes = await authedRequest.post(
      `/api/accounts/${customerSession.accountId}/solar-export/submissions`,
      {
        multipart: {
          quarter: '2027-Q1',
          generationKwh: '4350',
          exportKwh: '1970',
          meterPhoto: {
            name: 'solar-q1.jpg',
            mimeType: 'image/jpeg',
            buffer: VALID_JPEG,
          },
        },
      },
    );
    expect(jpegRes.status()).toBe(201);
    assertMatchesOperationResponse(
      'post',
      '/api/accounts/{accountId}/solar-export/submissions',
      jpegRes.status(),
      jpegRes.headers()['content-type'],
      await jpegRes.json(),
    );

    const webpRes = await authedRequest.post(
      `/api/accounts/${customerSession.accountId}/solar-export/submissions`,
      {
        multipart: {
          quarter: '2027-Q2',
          generationKwh: '4400',
          exportKwh: '1990',
          meterPhoto: {
            name: 'solar-q2.webp',
            mimeType: 'image/webp',
            buffer: VALID_WEBP,
          },
        },
      },
    );
    expect(webpRes.status()).toBe(201);
    assertMatchesOperationResponse(
      'post',
      '/api/accounts/{accountId}/solar-export/submissions',
      webpRes.status(),
      webpRes.headers()['content-type'],
      await webpRes.json(),
    );

    const updatedSummaryRes = await authedRequest.get(`/api/accounts/${customerSession.accountId}/solar-export`);
    const updatedSummary = await updatedSummaryRes.json();
    assertMatchesOperationResponse(
      'get',
      '/api/accounts/{accountId}/solar-export',
      updatedSummaryRes.status(),
      updatedSummaryRes.headers()['content-type'],
      updatedSummary,
    );
    expect(updatedSummary.submissions).toHaveLength(3);
  });

  test('rejects spoofed bytes, unsupported MIME, empty/oversized photo, ceiling > 999999, invalid quarter, and export > generation', async ({
    authedRequest,
    customerSession,
  }) => {
    const assertSolar422 = async (
      multipart: Record<string, string | { name: string; mimeType: string; buffer: Buffer }>,
      expectedCode: string,
    ) => {
      const res = await authedRequest.post(
        `/api/accounts/${customerSession.accountId}/solar-export/submissions`,
        { multipart },
      );
      expect(res.status()).toBe(422);
      const problem = await res.json();
      assertMatchesOperationResponse(
        'post',
        '/api/accounts/{accountId}/solar-export/submissions',
        res.status(),
        res.headers()['content-type'],
        problem,
      );
      expect(problem.errorCode).toBe(expectedCode);
    };

    await assertSolar422(
      {
        quarter: '2026-Q4',
        generationKwh: '4300',
        exportKwh: '1950',
        meterPhoto: {
          name: 'spoof.png',
          mimeType: 'image/png',
          buffer: Buffer.from('plain text pretending to be png'),
        },
      },
      'INVALID_PHOTO_SIGNATURE',
    );

    await assertSolar422(
      {
        quarter: '2026-Q4',
        generationKwh: '4300',
        exportKwh: '1950',
        meterPhoto: {
          name: 'notes.txt',
          mimeType: 'text/plain',
          buffer: Buffer.from('hello'),
        },
      },
      'UNSUPPORTED_PHOTO_TYPE',
    );

    await assertSolar422(
      {
        quarter: '2026-Q4',
        generationKwh: '4300',
        exportKwh: '1950',
        meterPhoto: {
          name: 'empty.png',
          mimeType: 'image/png',
          buffer: Buffer.alloc(0),
        },
      },
      'EMPTY_PHOTO',
    );

    const oversized = Buffer.alloc(2 * 1024 * 1024 + 1);
    VALID_PNG.copy(oversized);
    await assertSolar422(
      {
        quarter: '2026-Q4',
        generationKwh: '4300',
        exportKwh: '1950',
        meterPhoto: {
          name: 'huge.png',
          mimeType: 'image/png',
          buffer: oversized,
        },
      },
      'PHOTO_TOO_LARGE',
    );

    await assertSolar422(
      {
        quarter: '2026-Q4',
        generationKwh: '1000000',
        exportKwh: '1950',
        meterPhoto: {
          name: 'meter.png',
          mimeType: 'image/png',
          buffer: VALID_PNG,
        },
      },
      'INVALID_READING_FORMAT',
    );

    await assertSolar422(
      {
        quarter: '2026-Q9',
        generationKwh: '4300',
        exportKwh: '1950',
        meterPhoto: {
          name: 'meter.png',
          mimeType: 'image/png',
          buffer: VALID_PNG,
        },
      },
      'INVALID_QUARTER',
    );

    await assertSolar422(
      {
        quarter: '2026-Q4',
        generationKwh: '4220',
        exportKwh: '1980',
        meterPhoto: {
          name: 'meter.png',
          mimeType: 'image/png',
          buffer: VALID_PNG,
        },
      },
      'EXPORT_EXCEEDS_GENERATION',
    );
  });

  test('enforces cross-account 403 isolation on solar-export GET and POST endpoints', async ({
    authedRequest,
  }) => {
    const getRes = await authedRequest.get('/api/accounts/GE-100002/solar-export');
    expect(getRes.status()).toBe(403);
    assertMatchesOperationResponse(
      'get',
      '/api/accounts/{accountId}/solar-export',
      getRes.status(),
      getRes.headers()['content-type'],
      await getRes.json(),
    );

    const postRes = await authedRequest.post('/api/accounts/GE-100002/solar-export/submissions', {
      multipart: {
        quarter: '2026-Q4',
        generationKwh: '1100',
        exportKwh: '450',
        meterPhoto: { name: 'meter.png', mimeType: 'image/png', buffer: VALID_PNG },
      },
    });
    expect(postRes.status()).toBe(403);
    assertMatchesOperationResponse(
      'post',
      '/api/accounts/{accountId}/solar-export/submissions',
      postRes.status(),
      postRes.headers()['content-type'],
      await postRes.json(),
    );
  });
});
