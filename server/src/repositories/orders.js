const db = require('../config/db');

const PAGE_SIZE = 10;

function withItems(order) {
  const items = db
    .prepare(
      `SELECT id, group_item_id, quantity, price, name, specification, image_url, refunded
       FROM order_items
       WHERE order_id = ?`
    )
    .all(order.id);
  return {
    ...order,
    items: items.map((item) => ({
      ...item,
      name: item.name ?? 'Removed item',
      specification: item.specification ?? '',
      image_url: item.image_url ?? null,
    })),
  };
}

function findOwned(userId, orderId) {
  return db
    .prepare(
      `SELECT o.*, g.title AS group_title, g.status AS group_status,
              g.result_status AS group_result_status,
              g.pickup_address, g.deadline AS group_deadline,
              g.organizer_id, u.name AS organizer_name
       FROM orders o JOIN \`groups\` g ON g.id = o.group_id JOIN users u ON u.id = g.organizer_id
       WHERE o.id = ? AND o.user_id = ?`
    )
    .get(orderId, userId);
}

function listByUser(userId, { status = 'ALL', search = '', page = 1, pageSize = PAGE_SIZE } = {}) {
  const where = ['o.user_id = ?'];
  const params = [userId];
  if (status !== 'ALL') {
    where.push('o.status = ?');
    params.push(status);
  }
  if (search) {
    where.push('(CAST(o.id AS TEXT) = ? OR g.title LIKE ?)');
    params.push(search, `%${search}%`);
  }
  const whereSql = `WHERE ${where.join(' AND ')}`;
  const { cnt: total } = db
    .prepare(`SELECT COUNT(*) AS cnt FROM orders o JOIN \`groups\` g ON g.id = o.group_id ${whereSql}`)
    .get(...params);
  const items = db
    .prepare(
      `SELECT o.*, g.title AS group_title, g.result_status AS group_result_status,
              g.pickup_address, g.deadline AS group_deadline
       FROM orders o JOIN \`groups\` g ON g.id = o.group_id
       ${whereSql}
       ORDER BY o.id DESC
       LIMIT ? OFFSET ?`
    )
    .all(...params, pageSize, (page - 1) * pageSize)
    .map(withItems);
  return { items, total, page, pageSize };
}

// Creates one order per group, copies items, reserves stock and clears the cart in a single
// transaction, so a failure on any group rolls every order back
function createWithCart(userId, entries) {
  return db.transaction(() => {
    const insertOrder = db.prepare(
      'INSERT INTO orders (user_id, group_id, total_amount, status) VALUES (?, ?, ?, ?)'
    );
    const insertItem = db.prepare(
      `INSERT INTO order_items (order_id, group_item_id, quantity, price, name, specification, image_url)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    const reserveStock = db.prepare('UPDATE group_items SET stock = stock - ? WHERE id = ?');
    const clearCartLine = db.prepare('DELETE FROM cart_items WHERE id = ?');
    return entries.map(({ groupId, cartRows, total }) => {
      const info = insertOrder.run(userId, groupId, total, 'PENDING_PAYMENT');
      for (const row of cartRows) {
        insertItem.run(
          info.lastInsertRowid,
          row.item_id,
          row.quantity,
          row.price,
          row.name,
          row.specification ?? '',
          row.image_url ?? null
        );
        reserveStock.run(row.quantity, row.item_id);
        clearCartLine.run(row.cart_id);
      }
      return info.lastInsertRowid;
    });
  })();
}

function markPaid(orderId) {
  db.prepare("UPDATE orders SET status = 'PAID' WHERE id = ?").run(orderId);
}

function listByOrganizer(organizerId, { status = 'ALL', search = '', page = 1, pageSize = PAGE_SIZE } = {}) {
  const where = ['g.organizer_id = ?'];
  const params = [organizerId];
  if (status !== 'ALL') {
    where.push('o.status = ?');
    params.push(status);
  }
  if (search) {
    where.push('(CAST(o.id AS TEXT) = ? OR u.name LIKE ?)');
    params.push(search, `%${search}%`);
  }
  const whereSql = `WHERE ${where.join(' AND ')}`;
  const { cnt: total } = db
    .prepare(
      `SELECT COUNT(*) AS cnt
       FROM orders o JOIN \`groups\` g ON g.id = o.group_id JOIN users u ON u.id = o.user_id
       ${whereSql}`
    )
    .get(...params);
  const items = db
    .prepare(
      `SELECT o.id, o.user_id, o.group_id, o.total_amount, o.refund_amount, o.status, o.created_at,
              g.title AS group_title, u.name AS buyer_name
       FROM orders o
       JOIN \`groups\` g ON g.id = o.group_id
       JOIN users u ON u.id = o.user_id
       ${whereSql}
       ORDER BY o.id DESC
       LIMIT ? OFFSET ?`
    )
    .all(...params, pageSize, (page - 1) * pageSize);
  return { items, total, page, pageSize };
}

function findForOrganizer(organizerId, orderId) {
  return db
    .prepare(
      `SELECT o.id, o.user_id, o.group_id, o.total_amount, o.refund_amount, o.status, o.created_at,
              g.title AS group_title, u.name AS buyer_name
       FROM orders o
       JOIN \`groups\` g ON g.id = o.group_id
       JOIN users u ON u.id = o.user_id
       WHERE o.id = ? AND g.organizer_id = ?`
    )
    .get(orderId, organizerId);
}

// Refunds the order lines of failed items when a group closes; an order is only marked REFUNDED
// once its whole amount has been returned, otherwise it keeps its status for the fulfilled lines
const refundFailedItems = db.transaction((groupId) => {
  const failedIds = db
    .prepare("SELECT id FROM group_items WHERE group_id = ? AND result_status = 'FAILED'")
    .all(groupId)
    .map((row) => row.id);
  if (failedIds.length === 0) {
    return 0;
  }
  const placeholders = failedIds.map(() => '?').join(',');
  const affected = db
    .prepare("SELECT id, total_amount, refund_amount, status FROM orders WHERE group_id = ? AND status IN ('PAID', 'READY')")
    .all(groupId);
  for (const order of affected) {
    const { amount } = db
      .prepare(
        `SELECT COALESCE(SUM(price * quantity), 0) AS amount
         FROM order_items
         WHERE order_id = ? AND refunded = 0 AND group_item_id IN (${placeholders})`
      )
      .get(order.id, ...failedIds);
    db.prepare(
      `UPDATE order_items SET refunded = 1 WHERE order_id = ? AND group_item_id IN (${placeholders})`
    ).run(order.id, ...failedIds);
    if (amount <= 0) {
      continue;
    }
    const refundAmount = Math.round((order.refund_amount + amount) * 100) / 100;
    const status = refundAmount >= order.total_amount ? 'REFUNDED' : order.status;
    db.prepare('UPDATE orders SET refund_amount = ?, status = ? WHERE id = ?').run(
      refundAmount,
      status,
      order.id
    );
  }
  return affected.length;
});

// Cancelling an order returns its reserved units to the item stock
function releaseStock(orderId) {
  const rows = db
    .prepare('SELECT group_item_id, quantity FROM order_items WHERE order_id = ?')
    .all(orderId);
  const restore = db.prepare('UPDATE group_items SET stock = stock + ? WHERE id = ?');
  for (const row of rows) {
    restore.run(row.quantity, row.group_item_id);
  }
}

function updateStatus(orderId, status) {
  db.transaction(() => {
    if (status === 'CANCELLED') {
      const order = db.prepare('SELECT status, total_amount FROM orders WHERE id = ?').get(orderId);
      releaseStock(orderId);
      // Cancelling a paid order returns the money in full; unpaid orders never paid anything
      if (order.status === 'PAID' || order.status === 'READY') {
        db.prepare('UPDATE order_items SET refunded = 1 WHERE order_id = ?').run(orderId);
        db.prepare('UPDATE orders SET refund_amount = ? WHERE id = ?').run(order.total_amount, orderId);
      }
    }
    db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(status, orderId);
  })();
}

// Cancels unpaid orders older than the given window, returns the affected orders;
// cancelling returns their reserved units to the item stock
const cancelExpired = db.transaction((minutes) => {
  const rows = db
    .prepare(
      `SELECT id, group_id FROM orders
       WHERE status = 'PENDING_PAYMENT' AND created_at <= datetime('now', 'localtime', ?)`
    )
    .all(`-${minutes} minutes`);
  const cancel = db.prepare("UPDATE orders SET status = 'CANCELLED' WHERE id = ?");
  for (const row of rows) {
    releaseStock(row.id);
    cancel.run(row.id);
  }
  return rows;
});

module.exports = {
  withItems,
  findOwned,
  listByUser,
  createWithCart,
  markPaid,
  listByOrganizer,
  findForOrganizer,
  updateStatus,
  cancelExpired,
  refundFailedItems,
};