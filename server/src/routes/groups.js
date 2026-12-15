const express = require('express');
const cache = require('../utils/cache');
const groups = require('../repositories/groups');

const router = express.Router();

// Public group list, open groups by default
router.get('/', async (req, res) => {
  const category = req.query.category || 'ALL';
  const status = req.query.status || 'OPEN';
  const search = String(req.query.search ?? '').trim();
  const page = Math.max(1, Number(req.query.page) || 1);
  const rows = await cache.getOrSet(`groups:list:${category}:${status}:${search}:${page}`, () =>
    groups.list({ category, status, search, page })
  );
  res.json(rows);
});

router.get('/categories', (req, res) => {
  res.json(groups.listCategories());
});

router.get('/items/:id', (req, res) => {
  const item = groups.findItemWithGroup(req.params.id);
  if (!item) {
    return res.status(404).json({ message: 'Item not found' });
  }
  res.json(item);
});

router.get('/:id', async (req, res) => {
  const group = await cache.getOrSet(`groups:${req.params.id}`, () => groups.findById(req.params.id));
  if (!group) {
    return res.status(404).json({ message: 'Group buy not found' });
  }
  res.json(group);
});

router.get('/:id/items', async (req, res) => {
  const items = await cache.getOrSet(`groups:${req.params.id}:items`, () =>
    groups.listItems(req.params.id)
  );
  res.json(items);
});

module.exports = router;