const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const jwt = require('jsonwebtoken');

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'neighborhood-deal-tests-'));
process.env.DB_FILE = path.join(tempDir, 'test.sqlite');
process.env.JWT_SECRET = 'unit-test-secret';

const db = require('../src/config/db');
const users = require('../src/repositories/users');
const groups = require('../src/repositories/groups');
const cart = require('../src/repositories/cart');
const orders = require('../src/repositories/orders');
const { authRequired, organizerOnly, consumerOnly } = require('../src/middleware/auth');
const { detectImageType } = require('../src/utils/oss');
const cache = require('../src/utils/cache');

let organizer;
let consumer;
let group;
let item;

before(() => {
  organizer = users.create({ name: 'Organizer', email: 'organizer@test.local', password: 'hashed', role: 'organizer' });
  consumer = users.create({ name: 'Consumer', email: 'consumer@test.local', password: 'hashed', role: 'consumer' });
  group = groups.create(organizer.id, { title: 'Fresh Market', category: 'Fresh', pickup_address: 'Main Hall' });
  item = groups.createItem(group.id, {
    name: 'Apple Box', image_url: null, specification: '1kg', description: 'Fresh apples',
    price: 12.5, total_stock: 20, min_quantity: 2,
  });
});

after(() => {
  db.close();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

test('users repository creates and finds users by email and id', () => {
  assert.equal(users.findByEmail('consumer@test.local').id, consumer.id);
  assert.equal(users.findById(organizer.id).role, 'organizer');
  assert.equal(users.findByEmail('missing@test.local'), undefined);
});

test('users repository updates profile fields', () => {
  const updated = users.updateProfile(consumer.id, {
    name: 'Consumer Updated', address: 'Block A', phone: '12345678', avatar: 'avatar.png',
  });
  assert.equal(updated.name, 'Consumer Updated');
  assert.equal(updated.address, 'Block A');
  assert.equal(updated.phone, '12345678');
  assert.equal(updated.avatar, 'avatar.png');
});

test('groups repository creates groups and group items with initial stock', () => {
  assert.equal(group.status, 'OPEN');
  assert.equal(item.stock, 20);
  assert.equal(item.total_stock, 20);
  assert.equal(groups.findOwned(group.id, organizer.id).title, 'Fresh Market');
  assert.equal(groups.findOwned(group.id, consumer.id), undefined);
});

test('groups repository filters groups and attaches available items', () => {
  const result = groups.list({ category: 'Fresh', status: 'OPEN', search: 'Market' });
  assert.equal(result.total, 1);
  assert.equal(result.items[0].id, group.id);
  assert.equal(result.items[0].top_items[0].name, 'Apple Box');
});

test('groups repository updates total stock without reducing reserved stock', () => {
  db.prepare("INSERT INTO orders (user_id, group_id, total_amount, status) VALUES (?, ?, ?, 'PENDING_PAYMENT')")
    .run(consumer.id, group.id, 25);
  const orderId = db.prepare('SELECT last_insert_rowid() AS id').get().id;
  db.prepare('INSERT INTO order_items (order_id, group_item_id, quantity, price, name) VALUES (?, ?, ?, ?, ?)')
    .run(orderId, item.id, 5, 5, 'Apple Box');
  const updated = groups.updateItem(item.id, {
    name: 'Apple Box', image_url: null, specification: '1kg', description: 'Updated',
    price: 13, total_stock: 8, min_quantity: 2,
  });
  assert.equal(groups.reservedQuantity(item.id), 5);
  assert.equal(updated.stock, 3);
  assert.equal(updated.total_stock, 8);
});

test('groups repository removes an item from sale but preserves its record', () => {
  cart.saveQuantity(consumer.id, item.id, 1);
  groups.removeItem(item.id);
  assert.equal(groups.findItem(item.id).delisted, 1);
  assert.equal(cart.findByItem(consumer.id, item.id), undefined);
  assert.equal(groups.findItemWithGroup(item.id), undefined);
});

test('cart repository inserts and updates a user item quantity', () => {
  const freshItem = groups.createItem(group.id, {
    name: 'Bread', image_url: null, specification: 'Loaf', description: '',
    price: 4, total_stock: 10, min_quantity: 1,
  });
  cart.saveQuantity(consumer.id, freshItem.id, 2);
  cart.saveQuantity(consumer.id, freshItem.id, 4);
  assert.equal(cart.findByItem(consumer.id, freshItem.id).quantity, 4);
});

test('cart repository lists cart items in the public response shape', () => {
  const freshItem = groups.listItems(group.id).find((row) => row.name === 'Bread');
  cart.saveQuantity(consumer.id, freshItem.id, 3);
  const rows = cart.listByUser(consumer.id);
  const row = rows.find((entry) => entry.group_item_id === freshItem.id);
  assert.equal(row.quantity, 3);
  assert.equal(row.item.name, 'Bread');
  assert.equal(row.group.title, 'Fresh Market');
});

test('cart repository removes cart lines', () => {
  const freshItem = groups.listItems(group.id).find((row) => row.name === 'Bread');
  const row = cart.findByItem(consumer.id, freshItem.id);
  cart.remove(row.id);
  assert.equal(cart.findByItem(consumer.id, freshItem.id), undefined);
});

test('orders repository creates an order, snapshots items, reserves stock and clears cart', () => {
  const freshItem = groups.listItems(group.id).find((row) => row.name === 'Bread');
  cart.saveQuantity(consumer.id, freshItem.id, 2);
  const cartRow = cart.listForGroup(consumer.id, group.id)[0];
  const [orderId] = orders.createWithCart(consumer.id, [{
    groupId: group.id, cartRows: [cartRow], total: 8,
  }]);
  const order = orders.findOwned(consumer.id, orderId);
  assert.equal(order.status, 'PENDING_PAYMENT');
  assert.equal(order.total_amount, 8);
  assert.equal(orders.withItems(order).items[0].name, 'Bread');
  assert.equal(db.prepare('SELECT stock FROM group_items WHERE id = ?').get(freshItem.id).stock, 8);
  assert.equal(cart.findByItem(consumer.id, freshItem.id), undefined);
});

test('orders repository marks an order paid', () => {
  const freshItem = groups.createItem(group.id, {
    name: 'Milk', image_url: null, specification: '1L', description: '',
    price: 3, total_stock: 5, min_quantity: 1,
  });
  const [orderId] = orders.createWithCart(consumer.id, [{
    groupId: group.id,
    cartRows: [{ cart_id: -1, item_id: freshItem.id, quantity: 1, price: 3, name: 'Milk' }],
    total: 3,
  }]);
  orders.markPaid(orderId);
  assert.equal(db.prepare('SELECT status FROM orders WHERE id = ?').get(orderId).status, 'PAID');
});

test('orders repository cancellation restores reserved stock and refunds paid orders', () => {
  const freshItem = groups.createItem(group.id, {
    name: 'Orange', image_url: null, specification: '', description: '',
    price: 6, total_stock: 5, min_quantity: 1,
  });
  const [orderId] = orders.createWithCart(consumer.id, [{
    groupId: group.id,
    cartRows: [{ cart_id: -1, item_id: freshItem.id, quantity: 2, price: 6, name: 'Orange' }],
    total: 12,
  }]);
  orders.markPaid(orderId);
  orders.updateStatus(orderId, 'CANCELLED');
  const order = db.prepare('SELECT status, refund_amount FROM orders WHERE id = ?').get(orderId);
  assert.equal(order.status, 'CANCELLED');
  assert.equal(order.refund_amount, 12);
  assert.equal(db.prepare('SELECT stock FROM group_items WHERE id = ?').get(freshItem.id).stock, 5);
  assert.equal(db.prepare('SELECT refunded FROM order_items WHERE order_id = ?').get(orderId).refunded, 1);
});

test('auth middleware rejects missing and invalid bearer tokens', () => {
  const responses = [];
  const res = { status(code) { responses.push(code); return this; }, json(body) { responses.push(body); return this; } };
  authRequired({ headers: {} }, res, () => assert.fail('next should not run'));
  assert.equal(responses[0], 401);
  const badRes = { ...res };
  authRequired({ headers: { authorization: 'Bearer invalid' } }, badRes, () => assert.fail('next should not run'));
  assert.equal(responses[2], 401);
});

test('auth middleware attaches a verified user and calls next', () => {
  const token = jwt.sign({ id: consumer.id, role: 'consumer' }, process.env.JWT_SECRET);
  const req = { headers: { authorization: `Bearer ${token}` } };
  let called = false;
  authRequired(req, {}, () => { called = true; });
  assert.equal(called, true);
  assert.equal(req.user.id, consumer.id);
});

test('role middleware allows only the matching role', () => {
  let nextCount = 0;
  const res = { status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
  organizerOnly({ user: organizer }, res, () => nextCount++);
  assert.equal(nextCount, 1);
  organizerOnly({ user: consumer }, res, () => nextCount++);
  assert.equal(res.code, 403);
  consumerOnly({ user: consumer }, res, () => nextCount++);
  assert.equal(nextCount, 2);
});

test('image type detection uses file signatures instead of supplied MIME types', () => {
  assert.deepEqual(detectImageType(Buffer.from([0xff, 0xd8, 0xff, 0x00])), {
    contentType: 'image/jpeg', extension: 'jpg',
  });
  assert.deepEqual(detectImageType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), {
    contentType: 'image/png', extension: 'png',
  });
  assert.equal(detectImageType(Buffer.from('not an image')), null);
});

test('cache loads a missing key once and reuses the cached value', async () => {
  const key = `cache-test-${Date.now()}`;
  let calls = 0;
  const loader = async () => { calls++; return { value: 42 }; };
  assert.deepEqual(await cache.getOrSet(key, loader), { value: 42 });
  assert.deepEqual(await cache.getOrSet(key, loader), { value: 42 });
  assert.equal(calls, 1);
  cache.del(key);
  assert.deepEqual(await cache.getOrSet(key, loader), { value: 42 });
  assert.equal(calls, 2);
});

test('cache prefix invalidation removes matching keys only', async () => {
  await cache.getOrSet('unit-prefix:a', async () => 'a');
  await cache.getOrSet('unit-prefix:b', async () => 'b');
  await cache.getOrSet('unit-other:a', async () => 'other');
  cache.delByPrefix('unit-prefix:');
  let calls = 0;
  await cache.getOrSet('unit-prefix:a', async () => { calls++; return 'new'; });
  await cache.getOrSet('unit-other:a', async () => { calls++; return 'wrong'; });
  assert.equal(calls, 1);
});
