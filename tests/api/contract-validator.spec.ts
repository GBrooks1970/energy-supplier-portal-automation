import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { test, expect } from '@playwright/test';
import {
  assertMatchesOperationResponse,
  assertMatchesSchema,
  listComponentSchemas,
} from '../contracts/openapiValidator';

const AUDIT_SCRIPT = path.resolve(__dirname, '../../scripts/check-dotnet-audit.mjs');

test.describe('Negative controls: strict Ajv2020 contract validator & fail-closed NuGet audit script', () => {
  test('Ajv2020 rejects undocumented fields, wrong Content-Type, invalid patterns, and undeclared statuses', () => {
    expect(listComponentSchemas().length).toBeGreaterThanOrEqual(23);

    // (a) Unexpected additional property on closed object schema
    expect(() =>
      assertMatchesOperationResponse('get', '/api/accounts/{accountId}', 200, 'application/json', {
        accountId: 'GE-100001',
        customerName: 'Alice Green',
        tariffName: '100% Renewable Fixed 12M',
        unitRatePence: 24,
        offPeakRatePence: 24,
        standingChargePencePerDay: 60,
        balancePence: 4500,
        undocumentedField: 1,
      }),
    ).toThrow(/additional properties/i);

    // Also verify unevaluatedProperties: false on FaultRule (allOf composition)
    expect(() =>
      assertMatchesSchema('FaultRule', {
        target: 'billing-sync',
        mode: 'http-503',
        delayMs: 0,
        remainingHits: 1,
        configuredAtUtc: '2026-11-24T12:00:00Z',
        undocumentedField: 1,
      }),
    ).toThrow(/unevaluated properties/i);

    // (b) Wrong Content-Type rejected
    expect(() =>
      assertMatchesOperationResponse('get', '/api/accounts/{accountId}', 200, 'text/plain', {
        accountId: 'GE-100001',
        customerName: 'Alice Green',
        tariffName: '100% Renewable Fixed 12M',
        unitRatePence: 24,
        offPeakRatePence: 24,
        standingChargePencePerDay: 60,
        balancePence: 4500,
      }),
    ).toThrow(/Content-Type/i);

    // (c) Invalid quarter pattern rejected
    const baseSolar = {
      submissionId: 'FIT-101',
      accountId: 'GE-100001',
      quarter: '2026-Q4',
      generationKwh: 4300,
      exportKwh: 1950,
      generationDeltaKwh: 100,
      exportDeltaKwh: 50,
      generationPaymentPence: 700,
      exportPaymentPence: 750,
      totalCreditPence: 1450,
      newBalancePence: 3050,
      photoFileName: 'meter.png',
      photoContentType: 'image/png',
      photoSizeBytes: 16,
      photoSha256: 'a'.repeat(64),
      submittedAtUtc: '2026-11-24T12:00:00Z',
    };
    expect(() =>
      assertMatchesOperationResponse(
        'post',
        '/api/accounts/{accountId}/solar-export/submissions',
        201,
        'application/json',
        { ...baseSolar, quarter: '2026-Q9' },
      ),
    ).toThrow(/pattern/i);

    // (d) Invalid photoSha256 pattern rejected
    expect(() =>
      assertMatchesOperationResponse(
        'post',
        '/api/accounts/{accountId}/solar-export/submissions',
        201,
        'application/json',
        { ...baseSolar, photoSha256: 'not-hex' },
      ),
    ).toThrow(/pattern/i);

    // (e) Undeclared HTTP status code on /health rejected
    expect(() =>
      assertMatchesOperationResponse('get', '/health', 400, 'application/problem+json', {
        type: 'https://energy-portal.local/problems/invalid',
        title: 'Bad request',
        status: 400,
      }),
    ).toThrow(/not declared/i);
  });

  test('check-dotnet-audit.mjs fails closed on vulnerable package, malformed JSON, and empty input', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'esp-audit-nc-'));
    try {
      const vulnFile = path.join(tmpDir, 'vulnerable.json');
      fs.writeFileSync(
        vulnFile,
        JSON.stringify({
          version: 1,
          projects: [
            {
              path: 'src/EnergyPortal.Api/EnergyPortal.Api.csproj',
              frameworks: [
                {
                  framework: 'net10.0',
                  topLevelPackages: [],
                  transitivePackages: [
                    {
                      id: 'Simulated.Vulnerable.Package',
                      resolvedVersion: '1.2.3',
                      vulnerabilities: [
                        {
                          severity: 'High',
                          advisoryurl: 'https://github.com/advisories/GHSA-0000-0000-0000',
                        },
                      ],
                    },
                  ],
                },
              ],
            },
            {
              path: 'tests/EnergyPortal.Api.Tests/EnergyPortal.Api.Tests.csproj',
              frameworks: [{ framework: 'net10.0', topLevelPackages: [], transitivePackages: [] }],
            },
          ],
        }),
      );

      const vulnRun = spawnSync(process.execPath, [AUDIT_SCRIPT, '--input', vulnFile], {
        encoding: 'utf8',
      });
      expect(vulnRun.status).not.toBe(0);
      expect(vulnRun.stderr).toContain('Simulated.Vulnerable.Package');

      const malformedFile = path.join(tmpDir, 'malformed.json');
      fs.writeFileSync(malformedFile, '{not-valid-json');
      const malformedRun = spawnSync(process.execPath, [AUDIT_SCRIPT, '--input', malformedFile], {
        encoding: 'utf8',
      });
      expect(malformedRun.status).not.toBe(0);
      expect(malformedRun.stderr).toContain('fail-closed');

      const emptyFile = path.join(tmpDir, 'empty.json');
      fs.writeFileSync(emptyFile, '');
      const emptyRun = spawnSync(process.execPath, [AUDIT_SCRIPT, '--input', emptyFile], {
        encoding: 'utf8',
      });
      expect(emptyRun.status).not.toBe(0);

      const cleanFile = path.join(tmpDir, 'clean.json');
      fs.writeFileSync(
        cleanFile,
        JSON.stringify({
          version: 1,
          projects: [
            { path: 'src/EnergyPortal.Api/EnergyPortal.Api.csproj', frameworks: [] },
            { path: 'tests/EnergyPortal.Api.Tests/EnergyPortal.Api.Tests.csproj', frameworks: [] },
          ],
        }),
      );
      const cleanRun = spawnSync(process.execPath, [AUDIT_SCRIPT, '--input', cleanFile], {
        encoding: 'utf8',
      });
      expect(cleanRun.status).toBe(0);
      expect(cleanRun.stdout).toContain('0 vulnerable NuGet packages');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
