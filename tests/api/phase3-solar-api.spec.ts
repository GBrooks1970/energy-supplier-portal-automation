import { test, expect } from '../fixtures/portalFixtures';
import { assertMatchesSchema } from '../contracts/openapiValidator';

const VALID_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);

test.describe('Phase 3 REST API: Solar Export / Feed-in Tariff (FiT) & Photo Validation', () => {
  test('GET solar-export and POST multipart PNG submission conform to OpenAPI and credit balance', async ({
    authedRequest,
    customerSession,
  }) => {
    const summaryRes = await authedRequest.get(`/api/accounts/${customerSession.accountId}/solar-export`);
    expect(summaryRes.status()).toBe(200);
    assertMatchesSchema('SolarExportSummary', await summaryRes.json());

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
    assertMatchesSchema('SolarExportSubmission', submission);
    expect(submission.totalCreditPence).toBe(1450);
    expect(submission.newBalancePence).toBe(3050);

    const updatedSummary = await (
      await authedRequest.get(`/api/accounts/${customerSession.accountId}/solar-export`)
    ).json();
    assertMatchesSchema('SolarExportSummary', updatedSummary);
    expect(updatedSummary.totalExportCreditPence).toBe(1450);
  });

  test('rejects spoofed PNG magic bytes, unsupported MIME types, and export exceeding generation', async ({
    authedRequest,
    customerSession,
  }) => {
    const spoofRes = await authedRequest.post(
      `/api/accounts/${customerSession.accountId}/solar-export/submissions`,
      {
        multipart: {
          quarter: '2026-Q4',
          generationKwh: '4300',
          exportKwh: '1950',
          meterPhoto: {
            name: 'spoof.png',
            mimeType: 'image/png',
            buffer: Buffer.from('plain text pretending to be png'),
          },
        },
      },
    );
    expect(spoofRes.status()).toBe(422);
    expect((await spoofRes.json()).errorCode).toBe('INVALID_PHOTO_SIGNATURE');

    const txtRes = await authedRequest.post(
      `/api/accounts/${customerSession.accountId}/solar-export/submissions`,
      {
        multipart: {
          quarter: '2026-Q4',
          generationKwh: '4300',
          exportKwh: '1950',
          meterPhoto: {
            name: 'notes.txt',
            mimeType: 'text/plain',
            buffer: Buffer.from('hello'),
          },
        },
      },
    );
    expect(txtRes.status()).toBe(422);
    expect((await txtRes.json()).errorCode).toBe('UNSUPPORTED_PHOTO_TYPE');

    const impossibleRes = await authedRequest.post(
      `/api/accounts/${customerSession.accountId}/solar-export/submissions`,
      {
        multipart: {
          quarter: '2026-Q4',
          generationKwh: '4220',
          exportKwh: '1980',
          meterPhoto: {
            name: 'meter.png',
            mimeType: 'image/png',
            buffer: VALID_PNG,
          },
        },
      },
    );
    expect(impossibleRes.status()).toBe(422);
    expect((await impossibleRes.json()).errorCode).toBe('EXPORT_EXCEEDS_GENERATION');
  });

  test('enforces cross-account 403 isolation on solar-export endpoints', async ({ authedRequest }) => {
    const res = await authedRequest.get('/api/accounts/GE-100002/solar-export');
    expect(res.status()).toBe(403);
  });
});
