const express = require('express');
const cart = require('../repositories/cart');
const { authRequired, consumerOnly } = require('../middleware/auth');

const router = express.Router();

router.use(authRequired, consumerOnly);

router.get('/', (req, res) => {
  res.json(cart.listByUser(req.user.id));
});

router.post('/items', (req, res) => {
  const { group_item_id, quantity = 1 } = req.body ?? {};
  const qty = Number(quantity);
  if (!group_item_id || !Number.isInteger(qty) || qty < 1) {
    return res.status(400).json({ message: 'A valid item and quantity are required' });
  }
  const item = cart.findSellableItem(group_item_id);
  if (!item) {
    return res.status(404).json({ message: 'Item not found' });
  }
  if (item.group_status !== 'OPEN') {
    return res.status(400).json({ message: 'This group buy is closed' });
  }
  const existing = cart.findByItem(req.user.id, group_item_id);
  const nextQty = (existing?.quantity ?? 0) + qty;
  if (nextQty > item.stock) {
    return res.status(400).json({ message: `Only ${item.stock} left in stock` });
  }
  cart.saveQuantity(req.user.id, group_item_id, nextQty);
  const saved = cart.findByItem(req.user.id, group_item_id);
  res.status(201).json(cart.toCartItem(cart.findOwnedRow(req.user.id, saved.id)));
});

router.put('/items/:id', (req, res) => {
  const row = cart.findOwnedRow(req.user.id, req.params.id);
  if (!row) {
    return res.status(404).json({ message: 'Cart item not found' });
  }
  const qty = Number(req.body?.quantity);
  if (!Number.isInteger(qty) || qty < 1) {
    return res.status(400).json({ message: 'Quantity must be a positive number' });
  }
  if (row.group_status !== 'OPEN') {
    return res.status(400).json({ message: 'This group buy is closed' });
  }
  if (qty > row.stock) {
    return res.status(400).json({ message: `Only ${row.stock} left in stock` });
  }
  cart.updateQuantity(row.id, qty);
  res.json(cart.toCartItem({ ...row, quantity: qty }));
});

router.delete('/items/:id', (req, res) => {
  const row = cart.findOwnedRow(req.user.id, req.params.id);
  if (!row) {
    return res.status(404).json({ message: 'Cart item not found' });
  }
  cart.remove(row.id);
  res.status(204).end();
});

module.exports = router;