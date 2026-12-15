const db = require('../config/db');

function findByEmail(email) {
  return db.prepare('SELECT * FROM users WHERE email = ?').get(email);
}

function findById(id) {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
}

function create({ name, email, password, role, address = '', phone = '' }) {
  const info = db
    .prepare('INSERT INTO users (name, email, password, role, address, phone) VALUES (?, ?, ?, ?, ?, ?)')
    .run(name, email, password, role, address, phone);
  return findById(info.lastInsertRowid);
}

function updateProfile(id, { name, address, phone, avatar }) {
  db.prepare(
    "UPDATE users SET name = ?, address = ?, phone = ?, avatar = ?, updated_at = datetime('now', 'localtime') WHERE id = ?"
  ).run(name, address, phone, avatar, id);
  return findById(id);
}

module.exports = { findByEmail, findById, create, updateProfile };