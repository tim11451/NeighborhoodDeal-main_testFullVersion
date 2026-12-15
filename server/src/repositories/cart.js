const db = require('../config/db');

const CART_SQL = `SELECT ci.id, ci.group_item_id, ci.quantity,
    gi.name, gi.specification, gi.price, gi.image_url, gi.group_id,
    gi.stock, gi.total_stock,
    g.title AS group_title, g.status AS group_status
  FROM cart_items ci
  JOIN group_items gi ON gi.id = ci.group_item_id
  JOIN \`groups\` g ON g.id = gi.group_id
  WHERE ci.user_id = ?`;

function toCartItem(row) {
  return {
    id: row.id,
    group_item_id: row.group_item_id,
    quantity: row.quantity,
    item: {
      id: row.group_item_id,
      name: row.name,
      specification: row.specification,
      price: row.price,
      stock: row.stock,
      total_stock: row.total_stock,
      image_url: row.image_url,
    },
    group: { id: row.group_id, title: row.group_title, status: row.group_status },
  };
}

// Rows include item and group fields for validation in routes
function listByUser(userId) {
  return db.prepare(`${CART_SQL} ORDER BY ci.id DESC`).all(userId).map(toCartItem);
}

function findOwnedRow(userId, cartItemId) {
  return db.prepare(`${CART_SQL} AND ci.id = ?`).get(userId, cartItemId);
}

function findByItem(userId, groupItemId) {
  return db.prepare('SELECT * FROM cart_items WHERE user_id = ? AND group_item_id = ?').get(userId, groupItemId);
}

function findSellableItem(groupItemId) {
  return db
    .prepare(
      `SELECT gi.*, g.status AS group_status
       FROM group_items gi JOIN \`groups\` g ON g.id = gi.group_id
       WHERE gi.id = ? AND gi.delisted = 0`
    )
    .get(groupItemId);
}

function saveQuantity(userId, groupItemId, quantity) {
  const existing = findByItem(userId, groupItemId);
  if (existing) {
    db.prepare('UPDATE cart_items SET quantity = ? WHERE id = ?').run(quantity, existing.id);
  } else {
    db.prepare('INSERT INTO cart_items (user_id, group_item_id, quantity) VALUES (?, ?, ?)').run(
      userId,
      groupItemId,
      quantity
    );
  }
}

function updateQuantity(id, quantity) {
  db.prepare('UPDATE cart_items SET quantity = ? WHERE id = ?').run(quantity, id);
}

function remove(id) {
  db.prepare('DELETE FROM cart_items WHERE id = ?').run(id);
}

// Cart lines of one group, used when placing an order
function listForGroup(userId, groupId) {
  return db
    .prepare(
      `SELECT ci.id AS cart_id, ci.quantity, gi.id AS item_id, gi.price, gi.stock,
              gi.name, gi.specification, gi.image_url
       FROM cart_items ci JOIN group_items gi ON gi.id = ci.group_item_id
       WHERE ci.user_id = ? AND gi.group_id = ?`
    )
    .all(userId, groupId);
}

module.exports = {
  toCartItem,
  listByUser,
  findOwnedRow,
  findByItem,
  findSellableItem,
  saveQuantity,
  updateQuantity,
  remove,
  listForGroup,
};