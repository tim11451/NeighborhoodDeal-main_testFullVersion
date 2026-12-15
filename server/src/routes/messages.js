const express = require('express');
const users = require('../repositories/users');
const messages = require('../repositories/messages');
const { authRequired } = require('../middleware/auth');

const router = express.Router();

router.use(authRequired);

// Finds the conversation partner; chats only happen between an organizer and a consumer
function findPartner(req, res) {
  const id = Number(req.params.peerId ?? req.body?.recipient_id);
  const partner = Number.isInteger(id) ? users.findById(id) : null;
  if (!partner || partner.role === req.user.role) {
    res.status(404).json({ message: 'Conversation partner not found' });
    return null;
  }
  return partner;
}

router.get('/summary', (req, res) => {
  res.json(messages.unreadSummary(req.user.id));
});

router.get('/conversations', (req, res) => {
  res.json(messages.listConversations(req.user.id));
});

router.get('/notifications', (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  res.json(messages.listNotifications(req.user.id, { page }));
});

router.post('/notifications/read', (req, res) => {
  res.json(messages.markNotificationsRead(req.user.id));
});

router.get('/thread/:peerId', (req, res) => {
  const partner = findPartner(req, res);
  if (!partner) {
    return;
  }
  const peer = { id: partner.id, name: partner.name, avatar: partner.avatar, role: partner.role };
  res.json({ peer, ...messages.findThread(req.user.id, partner.id) });
});

router.post('/thread/:peerId/read', (req, res) => {
  const peerId = Number(req.params.peerId);
  if (!Number.isInteger(peerId)) {
    return res.status(404).json({ message: 'Conversation partner not found' });
  }
  res.json(messages.markThreadRead(req.user.id, peerId));
});

router.post('/', (req, res) => {
  const partner = findPartner(req, res);
  if (!partner) {
    return;
  }
  const content = String(req.body?.content ?? '').trim();
  if (!content) {
    return res.status(400).json({ message: 'Message cannot be empty' });
  }
  if (content.length > 2000) {
    return res.status(400).json({ message: 'Messages are limited to 2000 characters' });
  }
  const orderId = Number(req.body?.order_id);
  const linked = Number.isInteger(orderId) && orderId > 0
    ? messages.findLinkedOrder(orderId, req.user.id, partner.id)
    : null;
  const message = messages.create({
    senderId: req.user.id,
    recipientId: partner.id,
    orderId: linked?.id ?? null,
    content,
  });
  res.status(201).json(message);
});

module.exports = router;