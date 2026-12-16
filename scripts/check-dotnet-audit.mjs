#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const REQUIRED_PROJECTS = ['EnergyPortal.Api', 'EnergyPortal.Api.Tests'];

function parseArgs(argv) {
  let inputPath = null;
  let reportPath = null;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--input') {
      inputPath = argv[i + 1] ?? '';
      i += 1;
    } else if (arg === '--report') {
      reportPath = argv[i + 1] ?? '';
      i += 1;
    } else {
      throw new Error(`Unsupported argument: ${arg}`);
    }
  }

  return { inputPath, reportPath };
}

function loadAuditJson(inputPath) {
  if (inputPath !== null) {
    if (!inputPath.trim()) {
      throw new Error('--input requires a file path.');
    }
    return fs.readFileSync(inputPath, 'utf8');
  }

  return execFileSync(
    'dotnet',
    ['list', 'EnergyPortal.sln', 'package', '--vulnerable', '--include-transitive', '--format', 'json'],
    { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 },
  );
}

function evaluateAudit(rawJson) {
  if (typeof rawJson !== 'string' || !rawJson.trim()) {
    throw new Error('NuGet audit output is empty.');
  }

  let parsed;
  try {
    parsed = JSON.parse(rawJson);
  } catch (err) {
    throw new Error(`Failed to parse NuGet audit JSON: ${err instanceof Error ? err.message : String(err)}`);
  }

  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.projects)) {
    throw new Error('NuGet audit JSON is missing required "projects" array.');
  }

  if (parsed.projects.length < REQUIRED_PROJECTS.length) {
    throw new Error(
      `Expected at least ${REQUIRED_PROJECTS.length} audited .NET projects, found ${parsed.projects.length}.`,
    );
  }

  const projectNames = new Set();
  const findings = [];

  for (const project of parsed.projects) {
    if (!project || typeof project.path !== 'string') {
      throw new Error('Encountered malformed project entry in NuGet audit JSON.');
    }
    const projectName = path.basename(project.path, path.extname(project.path));
    projectNames.add(projectName);

    const frameworks = Array.isArray(project.frameworks) ? project.frameworks : [];
    for (const fw of frameworks) {
      for (const bucket of ['topLevelPackages', 'transitivePackages']) {
        const packages = Array.isArray(fw?.[bucket]) ? fw[bucket] : [];
        for (const pkg of packages) {
          const vulnerabilities = Array.isArray(pkg?.vulnerabilities) ? pkg.vulnerabilities : [];
          for (const vuln of vulnerabilities) {
            findings.push({
              project: projectName,
              framework: fw?.framework ?? 'unknown',
              dependencyType: bucket,
              packageId: pkg?.id ?? 'unknown',
              resolvedVersion: pkg?.resolvedVersion ?? 'unknown',
              severity: vuln?.severity ?? 'Unknown',
              advisoryUrl: vuln?.advisoryurl ?? vuln?.advisoryUrl ?? '',
            });
          }
        }
      }
    }
  }

  for (const required of REQUIRED_PROJECTS) {
    if (!projectNames.has(required)) {
      throw new Error(`Required .NET project '${required}' missing from NuGet audit JSON.`);
    }
  }

  return {
    projectsAudited: Array.from(projectNames).sort(),
    vulnerabilityCount: findings.length,
    findings,
  };
}

try {
  const { inputPath, reportPath } = parseArgs(process.argv.slice(2));
  const rawJson = loadAuditJson(inputPath);
  const summary = evaluateAudit(rawJson);

  if (reportPath) {
    fs.mkdirSync(path.dirname(path.resolve(reportPath)), { recursive: true });
    fs.writeFileSync(
      reportPath,
      JSON.stringify({ auditedAtUtc: new Date().toISOString(), ...summary }, null, 2),
      'utf8',
    );
  }

  if (summary.vulnerabilityCount > 0) {
    console.error(
      `FAIL: Found ${summary.vulnerabilityCount} vulnerable NuGet package(s) across ${summary.projectsAudited.join(', ')}:`,
    );
    for (const f of summary.findings) {
      console.error(
        `  - [${f.severity}] ${f.project} (${f.framework}, ${f.dependencyType}): ${f.packageId}@${f.resolvedVersion} ${f.advisoryUrl}`,
      );
    }
    process.exit(1);
  }

  console.log(
    `OK: 0 vulnerable NuGet packages across ${summary.projectsAudited.length} projects (${summary.projectsAudited.join(', ')}).`,
  );
} catch (err) {
  console.error(`FAIL (fail-closed): ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
