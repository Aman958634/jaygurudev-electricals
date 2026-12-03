import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';

const backendDirectory = fileURLToPath(new URL('../', import.meta.url));

async function availablePort() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  return port;
}

test('public reads use a separate proxy-aware budget and emit Retry-After when exhausted', async () => {
  const port = await availablePort();
  const child = spawn(process.execPath, ['server.js'], {
    cwd: backendDirectory,
    env: {
      ...process.env,
      NODE_ENV: 'test',
      PORT: String(port),
      BIND_HOST: '127.0.0.1',
      TRUST_PROXY_HOPS: '1',
      PUBLIC_READ_RATE_LIMIT_MAX: '3',
      PUBLIC_READ_RATE_LIMIT_WINDOW_MS: '60000',
      GOOGLE_REVIEWS_SYNC_ENABLED: 'false',
    },
    stdio: 'ignore',
  });
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    for (let attempt = 0; attempt < 50; attempt += 1) {
      try {
        const health = await fetch(`${baseUrl}/api/health`);
        if (health.ok) break;
      } catch {
        // The process is still starting.
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }

    const customerA = { 'X-Forwarded-For': '198.51.100.101' };
    const firstThree = await Promise.all(Array.from({ length: 3 }, () => fetch(`${baseUrl}/api/health`, { headers: customerA })));
    assert.equal(firstThree.every((response) => response.status === 200), true);

    const blocked = await fetch(`${baseUrl}/api/health`, { headers: customerA });
    assert.equal(blocked.status, 429);
    assert.ok(Number(blocked.headers.get('retry-after')) >= 1);
    assert.ok(Number(blocked.headers.get('retry-after')) <= 60);

    const customerB = await fetch(`${baseUrl}/api/health`, { headers: { 'X-Forwarded-For': '198.51.100.102' } });
    assert.equal(customerB.status, 200);
  } finally {
    if (!child.killed) {
      const stopped = new Promise((resolve) => child.once('exit', resolve));
      child.kill();
      await stopped;
    }
  }
});
