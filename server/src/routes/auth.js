const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const users = require('../repositories/users');
const { authRequired } = require('../middleware/auth');

const router = express.Router();

const ROLES = ['consumer', 'organizer'];

function createToken(user) {
  return jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    phone: user.phone ?? '',
    avatar: user.avatar ?? '',
    address: user.address ?? '',
    status: user.status ?? 'ACTIVE',
    created_at: user.created_at,
  };
}

router.post('/register', (req, res) => {
  const { name, email, password, role = 'consumer', address = '', phone = '' } = req.body ?? {};
  if (!name?.trim() || !email?.trim() || !password) {
    return res.status(400).json({ message: 'Name, email and password are required' });
  }
  if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
    return res.status(400).json({ message: 'Please enter a valid email address' });
  }
  if (password.length < 6) {
    return res.status(400).json({ message: 'Password must be at least 6 characters' });
  }
  if (!ROLES.includes(role)) {
    return res.status(400).json({ message: 'Role must be consumer or organizer' });
  }
  const normalizedEmail = email.trim().toLowerCase();
  if (users.findByEmail(normalizedEmail)) {
    return res.status(409).json({ message: 'This email is already registered' });
  }
  const hash = bcrypt.hashSync(password, Number(process.env.BCRYPT_SALT_ROUNDS) || 10);
  const user = users.create({
    name: name.trim(),
    email: normalizedEmail,
    password: hash,
    role,
    address: role === 'organizer' ? String(address).trim() : '',
    phone: String(phone).trim(),
  });
  res.status(201).json({ token: createToken(user), user: publicUser(user) });
});

router.post('/login', (req, res) => {
  const { email, password } = req.body ?? {};
  if (!email || !password) {
    return res.status(400).json({ message: 'Email and password are required' });
  }
  const user = users.findByEmail(email.trim().toLowerCase());
  if (!user || !bcrypt.compareSync(password, user.password)) {
    return res.status(401).json({ message: 'Invalid email or password' });
  }
  if (user.status !== 'ACTIVE') {
    return res.status(403).json({ message: 'This account has been disabled' });
  }
  res.json({ token: createToken(user), user: publicUser(user) });
});

router.put('/me', authRequired, (req, res) => {
  const user = users.findById(req.user.id);
  if (!user) {
    return res.status(404).json({ message: 'User not found' });
  }
  const { name, phone, address, avatar } = req.body ?? {};
  const nextName = name === undefined ? user.name : String(name).trim();
  if (!nextName) {
    return res.status(400).json({ message: 'Name cannot be empty' });
  }
  const updated = users.updateProfile(user.id, {
    name: nextName,
    phone: phone === undefined ? user.phone : String(phone).trim(),
    address: address === undefined ? user.address : String(address).trim(),
    avatar: avatar === undefined ? user.avatar : avatar || null,
  });
  res.json(publicUser(updated));
});

module.exports = router;