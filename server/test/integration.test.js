const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');

const serverDir = path.resolve(__dirname, '..');
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'neighborhood-deal-integration-'));
const dbFile = path.join(tempDir, 'integration.sqlite');
const jwtSecret = 'integration-test-secret';

let child;
let baseUrl;
let organizerToken;
let consumerToken;
let groupId;
let itemId;
let paidOrderId;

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
      process.stderr.write(`Integration test server output:\n${output}\n`);
    }
  });

  try {
    await waitForServer(baseUrl);
  } catch (error) {
    process.stderr.write(`Integration test server output:\n${output}\n`);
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

test('API integration: organizer creates a group, consumer orders and pays, inventory stays consistent', async () => {
  const health = await api('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.status, 'ok');
  assert.equal(health.data.db, 'connected');

  const organizerRegistration = await api('/api/auth/register', {
    method: 'POST',
    body: {
      name: 'Integration Organizer',
      email: 'organizer-integration@example.test',
      password: 'password123',
      role: 'organizer',
      address: 'Test Pickup Point',
    },
  });
  assert.equal(organizerRegistration.status, 201);
  organizerToken = organizerRegistration.data.token;

  const consumerRegistration = await api('/api/auth/register', {
    method: 'POST',
    body: {
      name: 'Integration Consumer',
      email: 'consumer-integration@example.test',
      password: 'password123',
      role: 'consumer',
    },
  });
  assert.equal(consumerRegistration.status, 201);
  consumerToken = consumerRegistration.data.token;

  // Protected routes reject unauthenticated requests and enforce user roles.
  assert.equal((await api('/api/cart')).status, 401);
  assert.equal((await api('/api/cart', { token: organizerToken })).status, 403);
  assert.equal((await api('/api/organizer/groups', { token: consumerToken })).status, 403);

  const createdGroup = await api('/api/organizer/groups', {
    method: 'POST',
    token: organizerToken,
    body: {
      title: 'Integration Test Fresh Market',
      category: 'Fresh',
      pickup_address: 'Test Pickup Point',
      items: [{
        name: 'Test Apple Box',
        specification: '2kg',
        description: 'Integration test item',
        price: 10,
        total_stock: 8,
        min_quantity: 1,
      }],
    },
  });
  assert.equal(createdGroup.status, 201, JSON.stringify(createdGroup.data));
  groupId = createdGroup.data.id;

  const publicGroup = await api(`/api/groups/${groupId}`);
  assert.equal(publicGroup.status, 200);
  assert.equal(publicGroup.data.title, 'Integration Test Fresh Market');

  const publicItems = await api(`/api/groups/${groupId}/items`);
  assert.equal(publicItems.status, 200);
  assert.equal(publicItems.data.length, 1);
  itemId = publicItems.data[0].id;
  assert.equal(publicItems.data[0].stock, 8);

  const addedToCart = await api('/api/cart/items', {
    method: 'POST',
    token: consumerToken,
    body: { group_item_id: itemId, quantity: 2 },
  });
  assert.equal(addedToCart.status, 201, JSON.stringify(addedToCart.data));
  assert.equal(addedToCart.data.quantity, 2);

  const cartBeforeCheckout = await api('/api/cart', { token: consumerToken });
  assert.equal(cartBeforeCheckout.status, 200);
  assert.equal(cartBeforeCheckout.data.length, 1);

  const checkout = await api('/api/orders', {
    method: 'POST',
    token: consumerToken,
    body: { group_ids: [groupId] },
  });
  assert.equal(checkout.status, 201, JSON.stringify(checkout.data));
  assert.equal(checkout.data.length, 1);

  const orderId = checkout.data[0].id;
  paidOrderId = orderId;
  assert.equal(checkout.data[0].status, 'PENDING_PAYMENT');
  assert.equal(Number(checkout.data[0].total_amount), 20);
  assert.equal(checkout.data[0].items[0].quantity, 2);

  const cartAfterCheckout = await api('/api/cart', { token: consumerToken });
  assert.equal(cartAfterCheckout.status, 200);
  assert.equal(cartAfterCheckout.data.length, 0);

  const itemsAfterReservation = await api(`/api/groups/${groupId}/items`);
  assert.equal(itemsAfterReservation.status, 200);
  assert.equal(itemsAfterReservation.data[0].stock, 6);

  const payment = await api(`/api/orders/${orderId}/pay`, {
    method: 'POST',
    token: consumerToken,
    body: {},
  });
  assert.equal(payment.status, 200, JSON.stringify(payment.data));
  assert.equal(payment.data.status, 'PAID');

  const orderDetails = await api(`/api/orders/${orderId}`, { token: consumerToken });
  assert.equal(orderDetails.status, 200);
  assert.equal(orderDetails.data.status, 'PAID');
  assert.equal(orderDetails.data.items[0].name, 'Test Apple Box');

  // Paying changes the order state but must not reserve the same stock a second time.
  const finalItems = await api(`/api/groups/${groupId}/items`);
  assert.equal(finalItems.status, 200);
  assert.equal(finalItems.data[0].stock, 6);
});


test('edge cases: insufficient stock is rejected, duplicate checkout is blocked, cancellation restores stock once', async () => {
  // The first integration test has already bought 2 units from the original stock of 8.
  // Six units should remain. Adding seven to the cart must be rejected by the cart API.
  const before = await api(`/api/groups/${groupId}/items`);
  assert.equal(before.status, 200);
  const stockBefore = before.data[0].stock;
  assert.equal(stockBefore, 6);

  const excessiveCartAdd = await api('/api/cart/items', {
    method: 'POST',
    token: consumerToken,
    body: { group_item_id: itemId, quantity: stockBefore + 1 },
  });
  assert.equal(excessiveCartAdd.status, 400);

  // A valid cart addition can be checked out once.
  const cartAdd = await api('/api/cart/items', {
    method: 'POST',
    token: consumerToken,
    body: { group_item_id: itemId, quantity: 2 },
  });
  assert.equal(cartAdd.status, 201);

  const checkout = await api('/api/orders', {
    method: 'POST',
    token: consumerToken,
    body: { group_ids: [groupId] },
  });
  assert.equal(checkout.status, 201, JSON.stringify(checkout.data));
  assert.equal(checkout.data.length, 1);
  const orderId = checkout.data[0].id;

  const afterReservation = await api(`/api/groups/${groupId}/items`);
  assert.equal(afterReservation.data[0].stock, stockBefore - 2);

  // Checkout again with the same (now-cleared) cart must not create a second order.
  const duplicateCheckout = await api('/api/orders', {
    method: 'POST',
    token: consumerToken,
    body: { group_ids: [groupId] },
  });
  assert.equal(duplicateCheckout.status, 400);

  // Cancelling the pending order returns the reserved stock.
  const cancellation = await api(`/api/orders/${orderId}/cancel`, {
    method: 'POST',
    token: consumerToken,
    body: {},
  });
  assert.equal(cancellation.status, 200);
  assert.equal(cancellation.data.status, 'CANCELLED');

  const afterCancellation = await api(`/api/groups/${groupId}/items`);
  assert.equal(afterCancellation.data[0].stock, stockBefore);

  // A second cancellation is rejected and must not restore stock a second time.
  const repeatedCancellation = await api(`/api/orders/${orderId}/cancel`, {
    method: 'POST',
    token: consumerToken,
    body: {},
  });
  assert.equal(repeatedCancellation.status, 400);

  const finalInventory = await api(`/api/groups/${groupId}/items`);
  assert.equal(finalInventory.data[0].stock, stockBefore);
});


test('authorization: users cannot access another user\'s cart, orders, or organizer groups', async () => {
  const secondConsumerRegistration = await api('/api/auth/register', {
    method: 'POST',
    body: {
      name: 'Second Integration Consumer',
      email: 'consumer-two-integration@example.test',
      password: 'password123',
      role: 'consumer',
    },
  });
  assert.equal(secondConsumerRegistration.status, 201);
  const secondConsumerToken = secondConsumerRegistration.data.token;

  // Create a live cart row owned by the first consumer.
  const ownedCartItem = await api('/api/cart/items', {
    method: 'POST',
    token: consumerToken,
    body: { group_item_id: itemId, quantity: 1 },
  });
  assert.equal(ownedCartItem.status, 201, JSON.stringify(ownedCartItem.data));
  const cartItemId = ownedCartItem.data.id;

  // The second consumer must not be able to read, modify, or delete that cart row.
  const otherUserCart = await api('/api/cart', { token: secondConsumerToken });
  assert.equal(otherUserCart.status, 200);
  assert.equal(otherUserCart.data.length, 0);

  const otherUserCartUpdate = await api(`/api/cart/items/${cartItemId}`, {
    method: 'PUT',
    token: secondConsumerToken,
    body: { quantity: 3 },
  });
  assert.equal(otherUserCartUpdate.status, 404);

  const otherUserCartDelete = await api(`/api/cart/items/${cartItemId}`, {
    method: 'DELETE',
    token: secondConsumerToken,
  });
  assert.equal(otherUserCartDelete.status, 404);

  const originalCart = await api('/api/cart', { token: consumerToken });
  assert.equal(originalCart.status, 200);
  assert.equal(originalCart.data.length, 1);
  assert.equal(originalCart.data[0].quantity, 1);

  // A different consumer cannot read, pay, or cancel the first consumer's order.
  const otherUserOrderRead = await api(`/api/orders/${paidOrderId}`, { token: secondConsumerToken });
  assert.equal(otherUserOrderRead.status, 404);

  const otherUserOrderPay = await api(`/api/orders/${paidOrderId}/pay`, {
    method: 'POST',
    token: secondConsumerToken,
    body: {},
  });
  assert.equal(otherUserOrderPay.status, 404);

  const otherUserOrderCancel = await api(`/api/orders/${paidOrderId}/cancel`, {
    method: 'POST',
    token: secondConsumerToken,
    body: {},
  });
  assert.equal(otherUserOrderCancel.status, 404);

  // A different organizer cannot edit another organizer's group.
  const secondOrganizerRegistration = await api('/api/auth/register', {
    method: 'POST',
    body: {
      name: 'Second Integration Organizer',
      email: 'organizer-two-integration@example.test',
      password: 'password123',
      role: 'organizer',
      address: 'Another Pickup Point',
    },
  });
  assert.equal(secondOrganizerRegistration.status, 201);
  const secondOrganizerToken = secondOrganizerRegistration.data.token;

  const otherOrganizerGroupUpdate = await api(`/api/organizer/groups/${groupId}`, {
    method: 'PUT',
    token: secondOrganizerToken,
    body: { title: 'Unauthorized title change' },
  });
  assert.equal(otherOrganizerGroupUpdate.status, 404);

  const unchangedGroup = await api(`/api/groups/${groupId}`);
  assert.equal(unchangedGroup.status, 200);
  assert.equal(unchangedGroup.data.title, 'Integration Test Fresh Market');
});


test('concurrency: simultaneous checkouts cannot oversell the last unit', async () => {
  // Create a separate one-unit product and two independent consumers.
  const consumerARegistration = await api('/api/auth/register', {
    method: 'POST',
    body: {
      name: 'Concurrent Consumer A',
      email: 'consumer-concurrent-a@example.test',
      password: 'password123',
      role: 'consumer',
    },
  });
  assert.equal(consumerARegistration.status, 201, JSON.stringify(consumerARegistration.data));
  const consumerAToken = consumerARegistration.data.token;

  const consumerBRegistration = await api('/api/auth/register', {
    method: 'POST',
    body: {
      name: 'Concurrent Consumer B',
      email: 'consumer-concurrent-b@example.test',
      password: 'password123',
      role: 'consumer',
    },
  });
  assert.equal(consumerBRegistration.status, 201, JSON.stringify(consumerBRegistration.data));
  const consumerBToken = consumerBRegistration.data.token;

  const oneUnitGroup = await api('/api/organizer/groups', {
    method: 'POST',
    token: organizerToken,
    body: {
      title: 'Concurrency Test One-Unit Group',
      category: 'Other',
      pickup_address: 'Concurrency Test Pickup Point',
      items: [{
        name: 'Last Unit Product',
        specification: '1 unit',
        description: 'Used to test simultaneous checkout',
        price: 5,
        total_stock: 1,
        min_quantity: 1,
      }],
    },
  });
  assert.equal(oneUnitGroup.status, 201, JSON.stringify(oneUnitGroup.data));
  const oneUnitGroupId = oneUnitGroup.data.id;

  const publicItems = await api(`/api/groups/${oneUnitGroupId}/items`);
  assert.equal(publicItems.status, 200);
  assert.equal(publicItems.data.length, 1);
  const oneUnitItemId = publicItems.data[0].id;
  assert.equal(publicItems.data[0].stock, 1);

  // Both consumers add the last unit to their own carts before either checks out.
  const [cartA, cartB] = await Promise.all([
    api('/api/cart/items', {
      method: 'POST',
      token: consumerAToken,
      body: { group_item_id: oneUnitItemId, quantity: 1 },
    }),
    api('/api/cart/items', {
      method: 'POST',
      token: consumerBToken,
      body: { group_item_id: oneUnitItemId, quantity: 1 },
    }),
  ]);
  assert.equal(cartA.status, 201, JSON.stringify(cartA.data));
  assert.equal(cartB.status, 201, JSON.stringify(cartB.data));

  // Fire both checkout requests at the same time. Exactly one may reserve the unit.
  const [checkoutA, checkoutB] = await Promise.all([
    api('/api/orders', {
      method: 'POST',
      token: consumerAToken,
      body: { group_ids: [oneUnitGroupId] },
    }),
    api('/api/orders', {
      method: 'POST',
      token: consumerBToken,
      body: { group_ids: [oneUnitGroupId] },
    }),
  ]);

  const statuses = [checkoutA.status, checkoutB.status].sort((a, b) => a - b);
  assert.deepEqual(statuses, [201, 400]);

  const inventoryAfter = await api(`/api/groups/${oneUnitGroupId}/items`);
  assert.equal(inventoryAfter.status, 200);
  assert.equal(inventoryAfter.data[0].stock, 0, 'inventory must never become negative');

  const [ordersA, ordersB] = await Promise.all([
    api('/api/orders', { token: consumerAToken }),
    api('/api/orders', { token: consumerBToken }),
  ]);
  assert.equal(ordersA.status, 200);
  assert.equal(ordersB.status, 200);
  const createdOrders = [...ordersA.data.items, ...ordersB.data.items]
    .filter((order) => order.group_id === oneUnitGroupId);
  assert.equal(createdOrders.length, 1, 'only one order may be created for the single available unit');
  assert.equal(createdOrders[0].items[0].quantity, 1);

  const cartsAfter = await Promise.all([
    api('/api/cart', { token: consumerAToken }),
    api('/api/cart', { token: consumerBToken }),
  ]);
  assert.equal(cartsAfter[0].status, 200);
  assert.equal(cartsAfter[1].status, 200);
  assert.equal(cartsAfter[0].data.length + cartsAfter[1].data.length, 1,
    'the losing consumer should retain their cart item');
});

const jwt = require('jsonwebtoken');

test('security: malformed, forged, and expired tokens are rejected; registration validates input', async () => {
  const malformedToken = await api('/api/cart', { token: 'not-a-jwt' });
  assert.equal(malformedToken.status, 401);

  const forgedToken = jwt.sign({ id: 1, role: 'consumer' }, 'incorrect-test-secret');
  assert.equal((await api('/api/cart', { token: forgedToken })).status, 401);

  const expiredToken = jwt.sign(
    { id: 1, role: 'consumer' },
    jwtSecret,
    { expiresIn: -1 },
  );
  assert.equal((await api('/api/cart', { token: expiredToken })).status, 401);

  const invalidRegistrations = [
    { email: 'missing-name@example.test', password: 'password123', role: 'consumer' },
    { name: 'Invalid Email', email: 'not-an-email', password: 'password123', role: 'consumer' },
    { name: 'Short Password', email: 'short-password@example.test', password: '123', role: 'consumer' },
    { name: 'Invalid Role', email: 'invalid-role@example.test', password: 'password123', role: 'admin' },
  ];

  for (const body of invalidRegistrations) {
    const result = await api('/api/auth/register', { method: 'POST', body });
    assert.equal(result.status, 400, JSON.stringify({ body, response: result.data }));
  }

  // SQL-like text in a syntactically valid email must remain data, not alter the query.
  const injectionAttempt = await api('/api/auth/login', {
    method: 'POST',
    body: {
      email: "nobody'OR'1'='1'@example.test",
      password: "' OR '1'='1",
    },
  });
  assert.equal(injectionAttempt.status, 401);
});

test('security: image upload rejects fake image content and mismatched MIME types', async () => {
  async function uploadTestFile(bytes, mimeType, filename) {
    const form = new FormData();
    form.append('file', new Blob([bytes], { type: mimeType }), filename);
    const response = await fetch(`${baseUrl}/api/uploads/images`, {
      method: 'POST',
      headers: { authorization: `Bearer ${consumerToken}` },
      body: form,
    });
    const text = await response.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
    return { status: response.status, data };
  }

  const fakePng = await uploadTestFile(
    Buffer.from('this is not an image'),
    'image/png',
    'fake.png',
  );
  assert.equal(fakePng.status, 400);

  // PNG magic bytes declared as JPEG must also be rejected before any OSS call.
  const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const mismatchedMime = await uploadTestFile(pngSignature, 'image/jpeg', 'mismatch.jpg');
  assert.equal(mismatchedMime.status, 400);

  const unauthenticated = await fetch(`${baseUrl}/api/uploads/images`, { method: 'POST' });
  assert.equal(unauthenticated.status, 401);
});
