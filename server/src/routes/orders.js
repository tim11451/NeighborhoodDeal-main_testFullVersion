const express = require('express');
const cache = require('../utils/cache');
const orders = require('../repositories/orders');
const messages = require('../repositories/messages');
const cart = require('../repositories/cart');
const groups = require('../repositories/groups');
const { authRequired, consumerOnly } = require('../middleware/auth');

const router = express.Router();

router.use(authRequired, consumerOnly);

router.get('/', (req, res) => {
  const status = req.query.status || 'ALL';
  const search = String(req.query.search ?? '').trim();
  const page = Math.max(1, Number(req.query.page) || 1);
  res.json(orders.listByUser(req.user.id, { status, search, page }));
});

router.get('/:id', (req, res) => {
  const order = orders.findOwned(req.user.id, req.params.id);
  if (!order) {
    return res.status(404).json({ message: 'Order not found' });
  }
  res.json(orders.withItems(order));
});

router.post('/', (req, res) => {
  const groupIds = [
    ...new Set((Array.isArray(req.body?.group_ids) ? req.body.group_ids : []).map(Number).filter(Boolean)),
  ];
  if (groupIds.length === 0) {
    return res.status(400).json({ message: 'A group buy is required' });
  }
  const entries = [];
  for (const groupId of groupIds) {
    const group = groups.findById(groupId);
    if (!group) {
      return res.status(404).json({ message: 'Group buy not found' });
    }
    if (group.status !== 'OPEN' || (group.deadline && Date.parse(group.deadline) <= Date.now())) {
      return res.status(400).json({ message: `Group "${group.title}" is closed` });
    }
    const cartRows = cart.listForGroup(req.user.id, groupId);
    if (cartRows.length === 0) {
      return res.status(400).json({ message: 'Your cart has no items from this group buy' });
    }
    for (const row of cartRows) {
      if (row.quantity > row.stock) {
        return res.status(400).json({ message: `Not enough stock for "${row.name}"` });
      }
    }
    const total = Math.round(cartRows.reduce((sum, row) => sum + row.price * row.quantity, 0) * 100) / 100;
    entries.push({ groupId, cartRows, total });
  }
  // All groups are created in one transaction, so the cart is never half ordered
  const orderIds = orders.createWithCart(req.user.id, entries);
  for (const id of orderIds) {
    messages.orderPlaced(id);
  }
  cache.delByPrefix('groups:');
  res.status(201).json(orderIds.map((id) => orders.withItems(orders.findOwned(req.user.id, id))));
});

router.post('/:id/cancel', (req, res) => {
  const order = orders.findOwned(req.user.id, req.params.id);
  if (!order) {
    return res.status(404).json({ message: 'Order not found' });
  }
  if (order.status !== 'PENDING_PAYMENT') {
    return res.status(400).json({ message: 'Only pending payments can be cancelled' });
  }
  orders.updateStatus(order.id, 'CANCELLED');
  messages.orderCancelled(order.id, 'user');
  cache.delByPrefix('groups:');
  res.json(orders.withItems({ ...order, status: 'CANCELLED' }));
});

router.post('/:id/pay', (req, res) => {
  const order = orders.findOwned(req.user.id, req.params.id);
  if (!order) {
    return res.status(404).json({ message: 'Order not found' });
  }
  if (order.status === 'PAID') {
    return res.status(400).json({ message: 'This order is already paid' });
  }
  if (order.status !== 'PENDING_PAYMENT') {
    return res.status(400).json({ message: 'Only pending payments can be paid' });
  }
  if (order.group_status !== 'OPEN') {
    return res.status(400).json({ message: 'This group buy is closed, payment is not accepted' });
  }
  orders.markPaid(order.id);
  messages.orderPaid(order.id);
  cache.delByPrefix('groups:list:');
  res.json(orders.withItems({ ...order, status: 'PAID' }));
});

module.exports = router;