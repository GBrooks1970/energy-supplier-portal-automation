import { test, expect } from '@playwright/test';

test.describe('Phase 0 readiness and local-only fault control', () => {
  test('GET /health returns healthy readiness payload @smoke', async ({ request }) => {
    const response = await request.get('/health');
    expect(response.status()).toBe(200);

    const body = await response.json();
    expect(body).toMatchObject({
      status: 'healthy',
      service: 'energy-portal-api',
      environment: 'Testing',
      activeFaults: 0,
    });
    expect(typeof body.utcTime).toBe('string');
  });

  test('local fault injection lifecycle configures, reports, and resets cleanly', async ({ request }) => {
    const configure = await request.post('/api/test/faults', {
      data: {
        target: 'payment-gateway',
        mode: 'timeout',
        delayMs: 250,
        remainingHits: 1,
      },
    });
    expect(configure.status()).toBe(200);

    const healthDuringFault = await request.get('/health');
    expect((await healthDuringFault.json()).activeFaults).toBe(1);

    const reset = await request.post('/api/test/reset');
    expect(reset.status()).toBe(200);

    const healthAfterReset = await request.get('/health');
    expect((await healthAfterReset.json()).activeFaults).toBe(0);
  });
});
