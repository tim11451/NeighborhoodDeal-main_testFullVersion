const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');

const serverDir = path.resolve(__dirname, '..');
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'neighborhood-deal-stability-'));
const dbFile = path.join(tempDir, 'stability.sqlite');
const jwtSecret = 'stability-test-secret';

let child;
let baseUrl;
let organizerToken;
let groupId;

async function reservePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close((error) => error ? reject(error) : resolve(port));
    });
  });
}

async function waitForServer(url, timeoutMs = 10000) {
  const startedAt = Date.now();
  let lastError;
  while (Date.now() - startedAt < timeoutMs) {
    if (child && child.exitCode !== null) {
      throw new Error(`Server exited early with code ${child.exitCode}`);
    }
    try {
      const response = await fetch(`${url}/api/health`);
      if (response.ok) return;
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`Server did not become ready: ${lastError?.message || 'timeout'}`);
}

async function api(route, { method = 'GET', token, body } = {}) {
  const response = await fetch(`${baseUrl}${route}`, {
    method,
    headers: {
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  return { status: response.status, data };
}

before(async () => {
  const port = await reservePort();
  baseUrl = `http://127.0.0.1:${port}`;

  child = spawn(process.execPath, ['src/app.js'], {
    cwd: serverDir,
    env: {
      ...process.env,
      NODE_ENV: 'test',
      PORT: String(port),
      DB_FILE: dbFile,
      JWT_SECRET: jwtSecret,
      BCRYPT_SALT_ROUNDS: '4',
      CACHE_TTL_MS: '1000',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let output = '';
  child.stdout.on('data', (chunk) => { output += chunk.toString(); });
  child.stderr.on('data', (chunk) => { output += chunk.toString(); });
  child.on('exit', (code) => {
    if (code !== null && code !== 0) {
      process.stderr.write(`Stability test server output:\n${output}\n`);
    }
  });

  try {
    await waitForServer(baseUrl);

    const registration = await api('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Stability Test Organizer',
        email: 'stability-organizer@example.test',
        password: 'password123',
        role: 'organizer',
        address: 'Stability Test Pickup Point',
      },
    });
    assert.equal(registration.status, 201, JSON.stringify(registration.data));
    organizerToken = registration.data.token;

    const createdGroup = await api('/api/organizer/groups', {
      method: 'POST',
      token: organizerToken,
      body: {
        title: 'Stability Test Group',
        category: 'Fresh',
        pickup_address: 'Stability Test Pickup Point',
        items: [{
          name: 'Stability Test Apple',
          specification: '1kg',
          description: 'Test item for repeated public reads',
          price: 8,
          total_stock: 100,
          min_quantity: 1,
        }],
      },
    });
    assert.equal(createdGroup.status, 201, JSON.stringify(createdGroup.data));
    groupId = createdGroup.data.id;
  } catch (error) {
    process.stderr.write(`Stability test setup failed.\n`);
    throw error;
  }
});

after(async () => {
  if (child && child.exitCode === null) {
    await new Promise((resolve) => {
      child.once('exit', resolve);
      child.kill();
    });
  }
  fs.rmSync(tempDir, { recursive: true, force: true });
});

test('stability: concurrent public item-list requests all return valid responses', async () => {
  const requestCount = 40;
  const results = await Promise.all(
    Array.from({ length: requestCount }, () =>
      api(`/api/groups/${groupId}/items`)
    )
  );

  for (const result of results) {
    assert.equal(result.status, 200, JSON.stringify(result.data));
    assert.equal(Array.isArray(result.data), true);
    assert.equal(result.data.length, 1);
    assert.equal(result.data[0].name, 'Stability Test Apple');
  }
});

test('stability: an invalid endpoint request does not take the server down', async () => {
  const invalid = await api('/api/this-endpoint-does-not-exist');
  assert.equal(invalid.status, 404);

  const health = await api('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.status, 'ok');
  assert.equal(health.data.db, 'connected');
});

test('stability: repeated public reads do not cause subsequent requests to fail', async () => {
  const totalRequests = 60;
  const batchSize = 10;
  const statuses = [];

  for (let offset = 0; offset < totalRequests; offset += batchSize) {
    const batch = await Promise.all(
      Array.from({ length: Math.min(batchSize, totalRequests - offset) }, () =>
        api(`/api/groups/${groupId}/items`)
      )
    );
    statuses.push(...batch.map((result) => result.status));
  }

  assert.equal(statuses.length, totalRequests);
  assert.equal(statuses.every((status) => status === 200), true,
    `Unexpected response statuses: ${statuses.join(', ')}`);

  const health = await api('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.status, 'ok');
  assert.equal(health.data.db, 'connected');
});
