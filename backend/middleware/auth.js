const jwt = require('jsonwebtoken');
const db = require('../db/pool');
const sessions = require('../services/sessionService');

const authenticate = async (req, res, next) => {
  try {
    const token = req.cookies?.token;

    if (!token) {
      return res.status(401).json({ message: 'Authentication token required' });
    }

    const payload = jwt.verify(token, process.env.JWT_SECRET);
    await sessions.touchSession({ token }).catch(() => null);
    const result = await db.query(
      'SELECT id, name, email, role, created_at FROM users WHERE id = $1',
      [payload.id]
    );

    if (!result.rows[0]) {
      return res.status(401).json({ message: 'User no longer exists' });
    }

    req.user = result.rows[0];
    return next();
  } catch (error) {
    return res.status(401).json({ message: 'Invalid or expired token' });
  }
};

const authorize = (...roles) => (req, res, next) => {
  if (!req.user || !roles.includes(req.user.role)) {
    return res.status(403).json({ message: 'You do not have permission for this action' });
  }
  return next();
};

module.exports = { authenticate, authorize };
