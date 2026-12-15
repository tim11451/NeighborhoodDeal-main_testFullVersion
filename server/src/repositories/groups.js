const db = require('../config/db');
const orders = require('./orders');

const PAGE_SIZE = 10;

function listCategories() {
  return db.prepare('SELECT id, name FROM categories ORDER BY id').all();
}

function list({ category = 'ALL', status = 'OPEN', search = '', page = 1, pageSize = PAGE_SIZE } = {}) {
  const where = [];
  const params = [];
  if (status !== 'ALL') {
    where.push('g.status = ?');
    params.push(status);
  }
  if (category !== 'ALL') {
    where.push('g.category = ?');
    params.push(category);
  }
  if (search) {
    where.push(
      `(CAST(g.id AS TEXT) = ? OR g.title LIKE ? OR u.name LIKE ?
        OR EXISTS (SELECT 1 FROM group_items gi WHERE gi.group_id = g.id AND gi.delisted = 0 AND gi.name LIKE ?))`
    );
    params.push(search, `%${search}%`, `%${search}%`, `%${search}%`);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const { cnt: total } = db
    .prepare(
      `SELECT COUNT(*) AS cnt FROM \`groups\` g JOIN users u ON u.id = g.organizer_id ${whereSql}`
    )
    .get(...params);
  const items = db
    .prepare(
      `SELECT g.id, g.organizer_id, g.title, g.category, g.status, g.deadline, g.pickup_address,
              g.created_at, u.name AS organizer_name
       FROM \`groups\` g
       JOIN users u ON u.id = g.organizer_id
       ${whereSql}
       ORDER BY g.id DESC
       LIMIT ? OFFSET ?`
    )
    .all(...params, pageSize, (page - 1) * pageSize);
  return { items: attachTopItems(items), total, page, pageSize };
}

// Top 3 best-selling in-stock items per group, ranked by paid quantity
function attachTopItems(rows) {
  if (rows.length === 0) {
    return rows;
  }
  const ids = rows.map((row) => row.id);
  const soldItems = db
    .prepare(
      `SELECT gi.group_id, gi.id, gi.name, gi.image_url, gi.specification, gi.description,
              gi.price, gi.stock, gi.total_stock, gi.min_quantity,
              COALESCE(SUM(CASE WHEN o.status IN ('PAID', 'READY', 'COMPLETED') AND oi.refunded = 0 THEN oi.quantity END), 0) AS sold
       FROM group_items gi
       LEFT JOIN order_items oi ON oi.group_item_id = gi.id
       LEFT JOIN orders o ON o.id = oi.order_id
       WHERE gi.group_id IN (${ids.map(() => '?').join(',')}) AND gi.stock > 0 AND gi.delisted = 0
       GROUP BY gi.id
       ORDER BY gi.group_id, sold DESC, gi.id`
    )
    .all(...ids);
  const topByGroup = new Map();
  for (const item of soldItems) {
    const top = topByGroup.get(item.group_id) ?? [];
    if (top.length < 3) {
      top.push(item);
      topByGroup.set(item.group_id, top);
    }
  }
  return rows.map((row) => ({ ...row, top_items: topByGroup.get(row.id) ?? [] }));
}

function findById(id) {
  return db
    .prepare(
      `SELECT g.*, u.name AS organizer_name
       FROM \`groups\` g
       JOIN users u ON u.id = g.organizer_id
       WHERE g.id = ?`
    )
    .get(id);
}

function findOwned(id, organizerId) {
  return db.prepare('SELECT * FROM `groups` WHERE id = ? AND organizer_id = ?').get(id, organizerId);
}

function listByOrganizer(organizerId, { status = 'ALL', search = '', page = 1, pageSize = PAGE_SIZE } = {}) {
  const where = ['organizer_id = ?'];
  const params = [organizerId];
  if (status !== 'ALL') {
    where.push('status = ?');
    params.push(status);
  }
  if (search) {
    where.push('(CAST(id AS TEXT) = ? OR title LIKE ?)');
    params.push(search, `%${search}%`);
  }
  const whereSql = `WHERE ${where.join(' AND ')}`;
  const { cnt: total } = db.prepare(`SELECT COUNT(*) AS cnt FROM \`groups\` ${whereSql}`).get(...params);
  const items = db
    .prepare(
      `SELECT * FROM \`groups\` ${whereSql}
       ORDER BY id DESC
       LIMIT ? OFFSET ?`
    )
    .all(...params, pageSize, (page - 1) * pageSize);
  return { items, total, page, pageSize };
}

function create(organizerId, { title, category, pickup_address = '', deadline = '', status = 'OPEN' }) {
  const info = db
    .prepare(
      'INSERT INTO `groups` (organizer_id, title, category, pickup_address, deadline, status) VALUES (?, ?, ?, ?, ?, ?)'
    )
    .run(organizerId, title, category, pickup_address, deadline, status);
  return db.prepare('SELECT * FROM `groups` WHERE id = ?').get(info.lastInsertRowid);
}

// Creates a group and its items in one transaction
const createWithItems = db.transaction((organizerId, fields, items = []) => {
  const group = create(organizerId, fields);
  const insertItem = db.prepare(
    `INSERT INTO group_items (group_id, name, image_url, specification, description, price, stock, total_stock, min_quantity)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const item of items) {
    insertItem.run(
      group.id,
      item.name,
      item.image_url,
      item.specification,
      item.description,
      item.price,
      item.total_stock,
      item.total_stock,
      item.min_quantity
    );
  }
  return group;
});

function update(id, { title, category, pickup_address, deadline, status }) {
  db.prepare(
    'UPDATE `groups` SET title = ?, category = ?, pickup_address = ?, deadline = ?, status = ? WHERE id = ?'
  ).run(title, category, pickup_address, deadline, status, id);
  return db.prepare('SELECT * FROM `groups` WHERE id = ?').get(id);
}

function listItems(groupId) {
  return db
    .prepare('SELECT * FROM group_items WHERE group_id = ? AND delisted = 0 ORDER BY id')
    .all(groupId);
}

function findItem(itemId) {
  return db.prepare('SELECT * FROM group_items WHERE id = ?').get(itemId);
}

function findItemWithGroup(itemId) {
  return db
    .prepare(
      `SELECT gi.*,
              g.title AS group_title, g.category AS group_category, g.status AS group_status,
              g.deadline AS group_deadline, g.pickup_address AS group_pickup_address,
              g.result_status AS group_result_status, g.organizer_id AS group_organizer_id, u.name AS organizer_name
       FROM group_items gi
       JOIN \`groups\` g ON g.id = gi.group_id
       JOIN users u ON u.id = g.organizer_id
       WHERE gi.id = ? AND gi.delisted = 0`
    )
    .get(itemId);
}

function findOwnedItem(itemId, organizerId) {
  return db
    .prepare(
      `SELECT gi.*, g.status AS group_status FROM group_items gi
       JOIN \`groups\` g ON g.id = gi.group_id
       WHERE gi.id = ? AND g.organizer_id = ? AND gi.delisted = 0`
    )
    .get(itemId, organizerId);
}

function createItem(groupId, { name, image_url, specification, description, price, total_stock, min_quantity }) {
  const info = db
    .prepare(
      'INSERT INTO group_items (group_id, name, image_url, specification, description, price, stock, total_stock, min_quantity) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    )
    .run(groupId, name, image_url, specification, description, price, total_stock, total_stock, min_quantity);
  return findItem(info.lastInsertRowid);
}

function updateItem(id, { name, image_url, specification, description, price, total_stock, min_quantity }) {
  const stock = total_stock - reservedQuantity(id);
  db.prepare(
    'UPDATE group_items SET name = ?, image_url = ?, specification = ?, description = ?, price = ?, stock = ?, total_stock = ?, min_quantity = ? WHERE id = ?'
  ).run(name, image_url, specification, description, price, stock, total_stock, min_quantity, id);
  return findItem(id);
}

// Delisting keeps the row so orders placed for the item still settle normally
function removeItem(id) {
  db.transaction(() => {
    db.prepare('DELETE FROM cart_items WHERE group_item_id = ?').run(id);
    db.prepare('UPDATE group_items SET delisted = 1 WHERE id = ?').run(id);
  })();
}

// Units already reserved by orders; the total stock can never be lowered below this
function reservedQuantity(itemId) {
  return db
    .prepare(
      `SELECT COALESCE(SUM(oi.quantity), 0) AS reserved FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       WHERE oi.group_item_id = ? AND o.status != 'CANCELLED'`
    )
    .get(itemId).reserved;
}

// Compare paid quantities with min quantities when a group ends
function settleItemResults(groupId) {
  const rows = db
    .prepare(
      `SELECT gi.id, gi.min_quantity,
              COALESCE(SUM(CASE WHEN o.status IN ('PAID', 'READY', 'COMPLETED') THEN oi.quantity END), 0) AS paid_quantity
       FROM group_items gi
       LEFT JOIN order_items oi ON oi.group_item_id = gi.id
       LEFT JOIN orders o ON o.id = oi.order_id
       WHERE gi.group_id = ?
       GROUP BY gi.id`
    )
    .all(groupId);
  const updateStmt = db.prepare('UPDATE group_items SET result_status = ? WHERE id = ?');
  for (const row of rows) {
    updateStmt.run(row.paid_quantity >= row.min_quantity ? 'SUCCESS' : 'FAILED', row.id);
  }
}

// A group counts as formed when at least one of its items reached the minimum quantity;
// order lines of items that did not form are refunded
function settleGroupResults(groupId) {
  settleItemResults(groupId);
  const reached = db
    .prepare("SELECT 1 FROM group_items WHERE group_id = ? AND result_status = 'SUCCESS' LIMIT 1")
    .get(groupId);
  const result = reached ? 'SUCCESS' : 'FAILED';
  db.prepare('UPDATE `groups` SET result_status = ? WHERE id = ?').run(result, groupId);
  orders.refundFailedItems(groupId);
  return result;
}

// Deadline-expired groups are final; ending settles the item results and issues refunds
function endGroup(id) {
  db.prepare("UPDATE `groups` SET status = 'ENDED' WHERE id = ?").run(id);
  return settleGroupResults(id);
}

// Ends every group whose deadline has passed, whether it is open or manually closed
const endExpired = db.transaction(() => {
  const ids = db
    .prepare(
      `SELECT id FROM \`groups\`
       WHERE status IN ('OPEN', 'CLOSED') AND deadline != ''
         AND datetime(replace(deadline, 'T', ' ')) <= datetime('now', 'localtime')`
    )
    .all()
    .map((row) => row.id);
  for (const id of ids) {
    endGroup(id);
  }
  return ids;
});

module.exports = {
  listCategories,
  list,
  findById,
  findOwned,
  listByOrganizer,
  create,
  createWithItems,
  update,
  listItems,
  findItem,
  findItemWithGroup,
  findOwnedItem,
  createItem,
  updateItem,
  removeItem,
  reservedQuantity,
  endExpired,
};