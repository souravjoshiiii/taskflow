const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const users = require('../models/userModel');
const passwordResets = require('../models/passwordResetModel');
const { sendPasswordReset } = require('../utils/mailer');
const { createEmailVerification } = require('../services/authFeatureService');
const sessions = require('../services/sessionService');

const signToken = (user) =>
  jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '24h'
  });

const setAuthCookie = (res, token) => {
  res.cookie('token', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'Strict',
    maxAge: 24 * 60 * 60 * 1000
  });
};

const issueSession = async ({ req, res, user }) => {
  const token = signToken(user);
  setAuthCookie(res, token);
  await sessions.createSession({ userId: user.id, token, req }).catch(() => {});
  return token;
};

const signTempToken = (user) =>
  jwt.sign({ id: user.id, purpose: 'totp-login' }, process.env.JWT_SECRET, {
    expiresIn: '10m'
  });

const signup = async (req, res, next) => {
  try {
    const { name, email, password, role = 'Member' } = req.body;
    const existingUser = await users.findByEmail(email);

    if (existingUser) {
      return res.status(409).json({ error: 'Unable to create account with this email' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await users.create({ name, email, passwordHash, role });
    await createEmailVerification(user).catch(() => {});
    await issueSession({ req, res, user });

    return res.status(201).json({ user });
  } catch (error) {
    return next(error);
  }
};

const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const userWithPassword = await users.findByEmail(email);

    const isMatch = userWithPassword
      ? await bcrypt.compare(password, userWithPassword.password_hash)
      : false;
    if (!userWithPassword || !isMatch) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const user = await users.findById(userWithPassword.id);
    if (user.two_factor_enabled || user.totp_enabled) {
      return res.json({ requiresTOTP: true, tempToken: signTempToken(user) });
    }
    await issueSession({ req, res, user });
    return res.json({ user });
  } catch (error) {
    return next(error);
  }
};

const me = (req, res) => {
  res.json({ user: req.user });
};

const logout = (req, res) => {
  if (req.cookies?.token) sessions.revokeToken(req.cookies.token).catch(() => {});
  res.clearCookie('token');
  res.status(204).send();
};

const forgotPassword = async (req, res, next) => {
  try {
    const { email } = req.body;
    const user = await users.findByEmail(email);

    if (user) {
      const token = jwt.sign({ sub: user.id, purpose: 'reset-password' }, process.env.JWT_SECRET, { expiresIn: '15m' });
      await passwordResets.create({ email, token });
      await require('../db/pool').query(
        `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
         VALUES ($1, $2, NOW() + INTERVAL '15 minutes')`,
        [user.id, require('crypto').createHash('sha256').update(token).digest('hex')]
      );
      const frontendUrl = process.env.FRONTEND_URL || process.env.CORS_ORIGIN || 'http://localhost:3000';
      await sendPasswordReset({
        email,
        resetUrl: `${frontendUrl}/reset-password?token=${token}`
      });
    }

    return res.json({ message: 'If this email is registered, a reset link has been sent.' });
  } catch (error) {
    return next(error);
  }
};

const resetPassword = async (req, res, next) => {
  try {
    const { token, newPassword } = req.body;
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    if (payload.purpose !== 'reset-password') {
      return res.status(400).json({ error: 'Reset link is invalid or expired' });
    }
    const tokenHash = require('crypto').createHash('sha256').update(token).digest('hex');
    const recordResult = await require('../db/pool').query(
      `SELECT prt.id, u.email, u.id AS user_id
       FROM password_reset_tokens prt
       JOIN users u ON u.id = prt.user_id
       WHERE prt.user_id = $1 AND prt.token_hash = $2 AND prt.used_at IS NULL AND prt.expires_at > NOW()
       LIMIT 1`,
      [payload.sub, tokenHash]
    );
    const record = recordResult.rows[0];
    if (!record) return res.status(400).json({ error: 'Reset link is invalid or expired' });

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await users.updatePasswordByEmail({ email: record.email, passwordHash });
    await passwordResets.removeForEmail(record.email);
    await require('../db/pool').query('UPDATE password_reset_tokens SET used_at = NOW() WHERE id = $1', [record.id]);
    await sessions.revokeAllForUser({ userId: record.user_id });
    return res.json({ message: 'Password has been reset. Please log in.' });
  } catch (error) {
    return next(error);
  }
};

module.exports = { forgotPassword, issueSession, login, logout, me, resetPassword, signup };
