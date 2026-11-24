import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.ENERGY_PORTAL_URL || 'http://127.0.0.1:5085';

export const options = {
  stages: [
    { duration: '5s', target: 10 }, // ramp to month-end surge
    { duration: '15s', target: 20 }, // sustained read/check traffic
    { duration: '5s', target: 0 }, // cool-down
  ],
  thresholds: {
    http_req_duration: ['p(95)<300'],
    http_req_failed: ['rate<0.01'],
  },
};

export function setup() {
  const loginRes = http.post(
    `${BASE_URL}/api/auth/login`,
    JSON.stringify({
      email: 'alice.green@example.uk',
      password: 'GreenEnergy!2026',
    }),
    { headers: { 'Content-Type': 'application/json' } },
  );

  check(loginRes, { 'setup login succeeded': (r) => r.status === 200 });
  const body = loginRes.json();
  return { token: body.token, accountId: body.accountId };
}

export default function (data) {
  const headers = { Authorization: `Bearer ${data.token}` };

  const acct = http.get(`${BASE_URL}/api/accounts/${data.accountId}`, { headers });
  check(acct, { 'account 200': (r) => r.status === 200 });

  const readings = http.get(`${BASE_URL}/api/accounts/${data.accountId}/readings`, { headers });
  check(readings, { 'readings 200': (r) => r.status === 200 });

  const statements = http.get(`${BASE_URL}/api/accounts/${data.accountId}/statements`, { headers });
  check(statements, { 'statements 200': (r) => r.status === 200 });

  sleep(0.2);
}
