const db = require('../config/db');
const ws = require('../utils/ws');

const NOTIFICATION_PAGE_SIZE = 20;

const money = (value) => `$${Number(value).toFixed(2)}`;

function findById(id) {
  return db
    .prepare(
      `SELECT m.*, s.name AS sender_name, s.avatar AS sender_avatar, r.name AS recipient_name
       FROM messages m
       LEFT JOIN users s ON s.id = m.sender_id
       JOIN users r ON r.id = m.recipient_id
       WHERE m.id = ?`
    )
    .get(id);
}

// Unread counters travel with every push, so the client badge never drifts
function unreadSummary(userId) {
  const rows = db
    .prepare('SELECT type, COUNT(*) AS count FROM messages WHERE recipient_id = ? AND is_read = 0 GROUP BY type')
    .all(userId);
  const chat = rows.find((row) => row.type === 'CHAT')?.count ?? 0;
  const notifications = rows.find((row) => row.type === 'ORDER')?.count ?? 0;
  return { chat, notifications, total: chat + notifications };
}

function create({ senderId = null, recipientId, type = 'CHAT', orderId = null, groupId = null, title = '', content }) {
  const info = db
    .prepare(
      `INSERT INTO messages (sender_id, recipient_id, type, order_id, group_id, title, content)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(senderId, recipientId, type, orderId, groupId, title, content);
  const message = findById(info.lastInsertRowid);
  ws.pushToUser(recipientId, { type: 'message', message, unread: unreadSummary(recipientId) });
  return message;
}

// One row per conversation partner, carrying the latest message and the unread count
function listConversations(userId) {
  return db
    .prepare(
      `SELECT peer.id AS peer_id, peer.name AS peer_name, peer.avatar AS peer_avatar, peer.role AS peer_role,
              m.id AS last_id, m.content AS last_content, m.sender_id AS last_sender_id, m.created_at AS last_at,
              SUM(CASE WHEN m.recipient_id = ? AND m.is_read = 0 THEN 1 ELSE 0 END) AS unread
       FROM messages m
       JOIN users peer ON peer.id = CASE WHEN m.sender_id = ? THEN m.recipient_id ELSE m.sender_id END
       WHERE m.type = 'CHAT' AND (m.sender_id = ? OR m.recipient_id = ?)
       GROUP BY peer.id
       ORDER BY last_id DESC`
    )
    .all(userId, userId, userId, userId);
}

function findThread(userId, peerId) {
  const messages = db
    .prepare(
      `SELECT m.*, s.name AS sender_name, s.avatar AS sender_avatar
       FROM messages m
       LEFT JOIN users s ON s.id = m.sender_id
       WHERE m.type = 'CHAT'
         AND ((m.sender_id = ? AND m.recipient_id = ?) OR (m.sender_id = ? AND m.recipient_id = ?))
       ORDER BY m.id`
    )
    .all(userId, peerId, peerId, userId);
  return { messages };
}

function markThreadRead(userId, peerId) {
  db.prepare(
    "UPDATE messages SET is_read = 1 WHERE type = 'CHAT' AND recipient_id = ? AND sender_id = ? AND is_read = 0"
  ).run(userId, peerId);
  return unreadSummary(userId);
}

function listNotifications(userId, { page = 1, pageSize = NOTIFICATION_PAGE_SIZE } = {}) {
  const { cnt: total } = db
    .prepare("SELECT COUNT(*) AS cnt FROM messages WHERE recipient_id = ? AND type = 'ORDER'")
    .get(userId);
  const items = db
    .prepare(
      `SELECT m.id, m.title, m.content, m.order_id, m.group_id, m.is_read, m.created_at,
              g.title AS group_title
       FROM messages m
       LEFT JOIN \`groups\` g ON g.id = m.group_id
       WHERE m.recipient_id = ? AND m.type = 'ORDER'
       ORDER BY m.id DESC
       LIMIT ? OFFSET ?`
    )
    .all(userId, pageSize, (page - 1) * pageSize);
  return { items, total, page, pageSize };
}

function markNotificationsRead(userId) {
  db.prepare("UPDATE messages SET is_read = 1 WHERE recipient_id = ? AND type = 'ORDER' AND is_read = 0").run(userId);
  return unreadSummary(userId);
}

// A chat message may reference an order only when both participants are part of it
function findLinkedOrder(orderId, senderId, recipientId) {
  return db
    .prepare(
      `SELECT o.id FROM orders o JOIN \`groups\` g ON g.id = o.group_id
       WHERE o.id = ?
         AND ((o.user_id = ? AND g.organizer_id = ?) OR (o.user_id = ? AND g.organizer_id = ?))`
    )
    .get(orderId, senderId, recipientId, recipientId, senderId);
}

function orderInfo(orderId) {
  return db
    .prepare(
      `SELECT o.id, o.user_id, o.group_id, o.total_amount, o.refund_amount, o.status,
              g.title AS group_title, g.organizer_id, g.pickup_address, u.name AS buyer_name
       FROM orders o
       JOIN \`groups\` g ON g.id = o.group_id
       JOIN users u ON u.id = o.user_id
       WHERE o.id = ?`
    )
    .get(orderId);
}

function orderNote(order, title, content) {
  return create({
    recipientId: order.user_id,
    type: 'ORDER',
    orderId: order.id,
    groupId: order.group_id,
    title,
    content,
  });
}

function orderPlaced(orderId) {
  const order = orderInfo(orderId);
  if (!order) {
    return;
  }
  orderNote(
    order,
    `Order #${order.id} placed`,
    `Your order for "${order.group_title}" was placed (${money(order.total_amount)}). Pay within 15 minutes or it will be cancelled automatically.`
  );
  create({
    recipientId: order.organizer_id,
    type: 'ORDER',
    orderId: order.id,
    groupId: order.group_id,
    title: `New order #${order.id}`,
    content: `${order.buyer_name} placed order #${order.id} for "${order.group_title}" (${money(order.total_amount)}).`,
  });
}

function orderPaid(orderId) {
  const order = orderInfo(orderId);
  if (!order) {
    return;
  }
  orderNote(
    order,
    `Payment received for order #${order.id}`,
    `We received your payment of ${money(order.total_amount)} for "${order.group_title}". The organizer has been notified.`
  );
  create({
    recipientId: order.organizer_id,
    type: 'ORDER',
    orderId: order.id,
    groupId: order.group_id,
    title: `Order #${order.id} paid`,
    content: `${order.buyer_name} paid ${money(order.total_amount)} for "${order.group_title}".`,
  });
}

function orderReady(orderId) {
  const order = orderInfo(orderId);
  if (!order) {
    return;
  }
  const pickup = order.pickup_address ? ` Pickup at ${order.pickup_address}.` : '';
  orderNote(order, `Order #${order.id} is ready`, `Your order for "${order.group_title}" is ready for pickup.${pickup}`);
}

function orderCompleted(orderId) {
  const order = orderInfo(orderId);
  if (!order) {
    return;
  }
  orderNote(order, `Order #${order.id} completed`, `Thanks for joining "${order.group_title}". Enjoy your items!`);
}

// by: 'user' cancels own order, 'organizer' cancels on the consumer's behalf, 'timeout' is the unpaid sweep
function orderCancelled(orderId, by = 'user') {
  const order = orderInfo(orderId);
  if (!order) {
    return;
  }
  if (by === 'organizer') {
    const refund =
      Number(order.refund_amount) > 0 ? ` ${money(order.refund_amount)} has been refunded to you.` : '';
    orderNote(
      order,
      `Order #${order.id} cancelled`,
      `The organizer cancelled order #${order.id} for "${order.group_title}".${refund}`
    );
    return;
  }
  if (by === 'timeout') {
    orderNote(
      order,
      `Order #${order.id} cancelled`,
      `Order #${order.id} for "${order.group_title}" was cancelled because it was not paid within 15 minutes.`
    );
    return;
  }
  orderNote(
    order,
    `Order #${order.id} cancelled`,
    `You cancelled order #${order.id} for "${order.group_title}".`
  );
  create({
    recipientId: order.organizer_id,
    type: 'ORDER',
    orderId: order.id,
    groupId: order.group_id,
    title: `Order #${order.id} cancelled`,
    content: `${order.buyer_name} cancelled order #${order.id} for "${order.group_title}".`,
  });
}

// Notifies every participant (per order) and the organizer once a deadline settles the group
function groupEnded(groupId) {
  const group = db
    .prepare('SELECT id, title, organizer_id, result_status, pickup_address FROM `groups` WHERE id = ?')
    .get(groupId);
  if (!group) {
    return;
  }
  const orders = db
    .prepare(
      `SELECT id, user_id, status, total_amount, refund_amount
       FROM orders
       WHERE group_id = ? AND status != 'CANCELLED'
       ORDER BY id`
    )
    .all(groupId);
  const pickup = group.pickup_address ? ` Pickup at ${group.pickup_address}.` : '';
  for (const order of orders) {
    const refund = Number(order.refund_amount);
    let title;
    let content;
    if (order.status === 'PENDING_PAYMENT') {
      title = `"${group.title}" has ended`;
      content = `Order #${order.id} was not paid before "${group.title}" ended, so it can no longer be paid.`;
    } else if (group.result_status === 'FAILED') {
      title = `Refund issued for order #${order.id}`;
      content = `"${group.title}" did not reach its minimum quantities. ${money(refund)} from order #${order.id} has been refunded.`;
    } else if (refund > 0) {
      title = `Part of order #${order.id} was refunded`;
      content = `"${group.title}" has formed, but some items did not reach their minimum quantity. ${money(refund)} has been refunded.${pickup}`;
    } else {
      title = `"${group.title}" has formed`;
      content = `All items in your order reached their minimum quantity. The organizer will update your order when it is ready.${pickup}`;
    }
    create({
      recipientId: order.user_id,
      type: 'ORDER',
      orderId: order.id,
      groupId: group.id,
      title,
      content,
    });
  }
  const refunded = orders.filter((order) => Number(order.refund_amount) > 0).length;
  create({
    recipientId: group.organizer_id,
    type: 'ORDER',
    groupId: group.id,
    title: `"${group.title}" has ended`,
    content:
      group.result_status === 'SUCCESS'
        ? `The group buy formed. ${orders.length} orders were settled${
            refunded > 0 ? `, and ${refunded} received refunds for items that did not reach their minimum quantity` : ''
          }.`
        : `The group buy did not reach any minimum quantity. ${orders.length} orders were settled and refunds were issued.`,
  });
}

module.exports = {
  create,
  unreadSummary,
  listConversations,
  findThread,
  markThreadRead,
  listNotifications,
  markNotificationsRead,
  findLinkedOrder,
  orderPlaced,
  orderPaid,
  orderReady,
  orderCompleted,
  orderCancelled,
  groupEnded,
};