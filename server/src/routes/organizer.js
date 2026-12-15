const express = require('express');
const cache = require('../utils/cache');
const groups = require('../repositories/groups');
const orders = require('../repositories/orders');
const messages = require('../repositories/messages');
const { authRequired, organizerOnly } = require('../middleware/auth');

const router = express.Router();

router.use(authRequired, organizerOnly);

function clearGroupCache(groupId) {
  cache.del(`groups:${groupId}`);
  cache.del(`groups:${groupId}:items`);
  cache.delByPrefix('groups:list:');
}

function normalizeDeadline(value) {
  const deadline = String(value ?? '').trim();
  if (!deadline) {
    return '';
  }
  return Number.isNaN(Date.parse(deadline)) ? null : deadline;
}

// The allowed categories come from the same list the form renders
function isKnownCategory(name) {
  return groups.listCategories().some((category) => category.name === name);
}

function validateItemFields({ name, price, total_stock, min_quantity }) {
  if (!name) {
    return 'Item name is required';
  }
  if (!Number.isFinite(price) || price < 0) {
    return 'Price must be zero or more';
  }
  if (!Number.isInteger(total_stock) || total_stock < 0) {
    return 'Stock must be a whole number of zero or more';
  }
  if (!Number.isInteger(min_quantity) || min_quantity < 1) {
    return 'Minimum quantity must be at least 1';
  }
  return null;
}

router.get('/groups', (req, res) => {
  const status = req.query.status || 'ALL';
  const search = String(req.query.search ?? '').trim();
  const page = Math.max(1, Number(req.query.page) || 1);
  res.json(groups.listByOrganizer(req.user.id, { status, search, page }));
});

router.post('/groups', (req, res) => {
  const { title, category, pickup_address = '', items = [] } = req.body ?? {};
  const nextCategory = String(category ?? '').trim();
  if (!title?.trim() || !nextCategory) {
    return res.status(400).json({ message: 'Title and category are required' });
  }
  if (!isKnownCategory(nextCategory)) {
    return res.status(400).json({ message: `Category "${nextCategory}" is not available` });
  }
  const deadline = normalizeDeadline(req.body?.deadline);
  if (deadline === null) {
    return res.status(400).json({ message: 'Deadline must be a valid date and time' });
  }
  if (!Array.isArray(items)) {
    return res.status(400).json({ message: 'Items must be a list' });
  }
  const newItems = [];
  for (const raw of items) {
    const item = {
      name: raw?.name?.trim() ?? '',
      image_url: raw?.image_url ?? null,
      specification: String(raw?.specification ?? '').trim(),
      description: String(raw?.description ?? '').trim(),
      price: Number(raw?.price),
      total_stock: Number(raw?.total_stock),
      min_quantity: Number(raw?.min_quantity ?? 1),
    };
    const invalid = validateItemFields(item);
    if (invalid) {
      return res.status(400).json({ message: invalid });
    }
    newItems.push(item);
  }
  const fields = {
    title: title.trim(),
    category: nextCategory,
    pickup_address: String(pickup_address ?? '').trim(),
    deadline,
  };
  const group = groups.createWithItems(req.user.id, fields, newItems);
  cache.delByPrefix('groups:list:');
  res.status(201).json(group);
});

router.put('/groups/:id', (req, res) => {
  const group = groups.findOwned(req.params.id, req.user.id);
  if (!group) {
    return res.status(404).json({ message: 'Group buy not found' });
  }
  if (group.status === 'ENDED') {
    return res.status(400).json({
      message: 'An ended group buy is final, copy it into a new group instead',
    });
  }
  const { title, category, pickup_address, deadline, status } = req.body ?? {};
  const nextTitle = title === undefined ? group.title : String(title).trim();
  const nextCategory = category === undefined ? group.category : String(category).trim();
  const nextPickupAddress =
    pickup_address === undefined ? group.pickup_address ?? '' : String(pickup_address).trim();
  const nextDeadline = deadline === undefined ? group.deadline ?? '' : normalizeDeadline(deadline);
  const nextStatus = status === undefined ? group.status : status;
  if (!nextTitle || !nextCategory) {
    return res.status(400).json({ message: 'Title and category cannot be empty' });
  }
  // Only a category sent by the client is checked, so groups keeping an older value stay editable
  if (category !== undefined && !isKnownCategory(nextCategory)) {
    return res.status(400).json({ message: `Category "${nextCategory}" is not available` });
  }
  if (nextDeadline === null) {
    return res.status(400).json({ message: 'Deadline must be a valid date and time' });
  }
  if (!['OPEN', 'CLOSED'].includes(nextStatus)) {
    return res.status(400).json({ message: 'Status must be OPEN or CLOSED' });
  }
  if (
    nextStatus === 'OPEN' &&
    group.status === 'CLOSED' &&
    nextDeadline &&
    Date.parse(nextDeadline) <= Date.now()
  ) {
    return res.status(400).json({
      message: 'This group buy has passed its deadline, copy it into a new group instead',
    });
  }
  const updated = groups.update(group.id, {
    title: nextTitle,
    category: nextCategory,
    pickup_address: nextPickupAddress,
    deadline: nextDeadline,
    status: nextStatus,
  });
  // Manual close pauses a group without settling it; only the deadline sweep ends and settles a group
  clearGroupCache(group.id);
  res.json(updated);
});

router.post('/groups/:id/items', (req, res) => {
  const group = groups.findOwned(req.params.id, req.user.id);
  if (!group) {
    return res.status(404).json({ message: 'Group buy not found' });
  }
  if (group.status === 'ENDED') {
    return res.status(400).json({ message: 'An ended group buy cannot be changed' });
  }
  const {
    name,
    image_url = null,
    specification = '',
    description = '',
    price,
    total_stock,
    min_quantity = 1,
  } = req.body ?? {};
  const fields = {
    name: name?.trim() ?? '',
    image_url,
    specification: String(specification ?? '').trim(),
    description: String(description ?? '').trim(),
    price: Number(price),
    total_stock: Number(total_stock),
    min_quantity: Number(min_quantity),
  };
  const invalid = validateItemFields(fields);
  if (invalid) {
    return res.status(400).json({ message: invalid });
  }
  const item = groups.createItem(group.id, fields);
  clearGroupCache(group.id);
  res.status(201).json(item);
});

router.put('/items/:id', (req, res) => {
  const item = groups.findOwnedItem(req.params.id, req.user.id);
  if (!item) {
    return res.status(404).json({ message: 'Item not found' });
  }
  if (item.group_status === 'ENDED') {
    return res.status(400).json({ message: 'An ended group buy cannot be changed' });
  }
  const { name, image_url, specification, description, price, total_stock, min_quantity } = req.body ?? {};
  const fields = {
    name: name === undefined ? item.name : String(name).trim(),
    image_url: image_url === undefined ? item.image_url : image_url,
    specification:
      specification === undefined ? item.specification : String(specification).trim(),
    description: description === undefined ? item.description : String(description).trim(),
    price: price === undefined ? item.price : Number(price),
    total_stock: total_stock === undefined ? item.total_stock : Number(total_stock),
    min_quantity: min_quantity === undefined ? item.min_quantity : Number(min_quantity),
  };
  const invalid = validateItemFields(fields);
  if (invalid) {
    return res.status(400).json({ message: invalid });
  }
  const reserved = groups.reservedQuantity(item.id);
  if (fields.total_stock < reserved) {
    return res.status(400).json({
      message: `Total stock cannot be below the ${reserved} units already ordered`,
    });
  }
  const updated = groups.updateItem(item.id, fields);
  clearGroupCache(item.group_id);
  res.json(updated);
});

router.delete('/items/:id', (req, res) => {
  const item = groups.findOwnedItem(req.params.id, req.user.id);
  if (!item) {
    return res.status(404).json({ message: 'Item not found' });
  }
  if (item.group_status === 'ENDED') {
    return res.status(400).json({ message: 'An ended group buy cannot be changed' });
  }
  groups.removeItem(item.id);
  clearGroupCache(item.group_id);
  res.status(204).end();
});

router.get('/orders', (req, res) => {
  const status = req.query.status || 'ALL';
  const search = String(req.query.search ?? '').trim();
  const page = Math.max(1, Number(req.query.page) || 1);
  res.json(orders.listByOrganizer(req.user.id, { status, search, page }));
});

router.get('/orders/:id', (req, res) => {
  const order = orders.findForOrganizer(req.user.id, req.params.id);
  if (!order) {
    return res.status(404).json({ message: 'Order not found' });
  }
  res.json(orders.withItems(order));
});

const ORDER_STATUS_FLOW = {
  PENDING_PAYMENT: ['CANCELLED'],
  PAID: ['READY', 'CANCELLED'],
  READY: ['COMPLETED', 'CANCELLED'],
};

router.put('/orders/:id/status', (req, res) => {
  const order = orders.findForOrganizer(req.user.id, req.params.id);
  if (!order) {
    return res.status(404).json({ message: 'Order not found' });
  }
  const { status } = req.body ?? {};
  if (!(ORDER_STATUS_FLOW[order.status] ?? []).includes(status)) {
    return res.status(400).json({ message: `Cannot change a ${order.status} order to ${status}` });
  }
  orders.updateStatus(order.id, status);
  if (status === 'READY') {
    messages.orderReady(order.id);
  } else if (status === 'COMPLETED') {
    messages.orderCompleted(order.id);
  } else if (status === 'CANCELLED') {
    messages.orderCancelled(order.id, 'organizer');
  }
  clearGroupCache(order.group_id);
  res.json(orders.findForOrganizer(req.user.id, order.id));
});

module.exports = router;