const jwt = require('jsonwebtoken');

function authRequired(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ message: 'Please log in first' });
  }
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ message: 'Session expired, please log in again' });
  }
}

function organizerOnly(req, res, next) {
  if (req.user?.role !== 'organizer') {
    return res.status(403).json({ message: 'Organizer access only' });
  }
  next();
}

function consumerOnly(req, res, next) {
  if (req.user?.role !== 'consumer') {
    return res.status(403).json({ message: 'Organizers cannot use shopping features' });
  }
  next();
}

module.exports = { authRequired, organizerOnly, consumerOnly };