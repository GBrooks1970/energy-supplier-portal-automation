import { test, expect } from '../fixtures/portalFixtures';
import { assertMatchesOperationResponse } from '../contracts/openapiValidator';

test.describe('Phase 0 readiness and local-only fault control', () => {
  test('GET /health returns OpenAPI-conformant readiness payload without resetting state @smoke', async ({
    request,
  }) => {
    const response = await request.get('/health');
    expect(response.status()).toBe(200);

    const body = await response.json();
    assertMatchesOperationResponse('get', '/health', response.status(), response.headers()['content-type'], body);

    expect(body).toMatchObject({
      status: 'healthy',
      service: 'energy-portal-api',
    });
    expect(typeof body.environment).toBe('string');
    expect(body.environment.length).toBeGreaterThan(0);
    expect(body.activeFaults).toBeGreaterThanOrEqual(0);
    expect(typeof body.utcTime).toBe('string');
  });

  test('local fault injection lifecycle conforms to OpenAPI and cleans up reliably', async ({
    request,
    faultController,
  }) => {
    // Use faultController so any mid-test assertion failure still clears faults automatically
    await faultController.clear();

    const configure = await request.post('/api/test/faults', {
      data: {
        target: 'payment-gateway',
        mode: 'timeout',
        delayMs: 250,
        remainingHits: 1,
      },
    });
    expect(configure.status()).toBe(200);
    assertMatchesOperationResponse(
      'post',
      '/api/test/faults',
      configure.status(),
      configure.headers()['content-type'],
      await configure.json(),
    );

    const listRes = await request.get('/api/test/faults');
    expect(listRes.status()).toBe(200);
    const listBody = await listRes.json();
    assertMatchesOperationResponse(
      'get',
      '/api/test/faults',
      listRes.status(),
      listRes.headers()['content-type'],
      listBody,
    );
    expect(listBody.faults).toHaveLength(1);

    const healthDuringFault = await request.get('/health');
    expect((await healthDuringFault.json()).activeFaults).toBe(1);

    const clearRes = await request.delete('/api/test/faults');
    expect(clearRes.status()).toBe(200);
    assertMatchesOperationResponse(
      'delete',
      '/api/test/faults',
      clearRes.status(),
      clearRes.headers()['content-type'],
      await clearRes.json(),
    );

    const reset = await request.post('/api/test/reset');
    expect(reset.status()).toBe(200);
    assertMatchesOperationResponse(
      'post',
      '/api/test/reset',
      reset.status(),
      reset.headers()['content-type'],
      await reset.json(),
    );

    const healthAfterReset = await request.get('/health');
    expect((await healthAfterReset.json()).activeFaults).toBe(0);
  });

  test('POST /api/test/reset rejects non-loopback Origin with 403 and emits no wildcard CORS', async ({
    request,
  }) => {
    const res = await request.post('/api/test/reset', {
      headers: { Origin: 'https://evil.example' },
    });
    expect(res.status()).toBe(403);
    expect(res.headers()['access-control-allow-origin']).toBeUndefined();

    const problem = await res.json();
    assertMatchesOperationResponse('post', '/api/test/reset', res.status(), res.headers()['content-type'], problem);
    expect(problem.errorCode).toBe('TEST_CONTROL_FORBIDDEN');
  });
});
