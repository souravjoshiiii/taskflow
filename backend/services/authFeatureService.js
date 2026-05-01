const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db/pool');
const users = require('../models/userModel');
const { queueEmail } = require('./notificationService');

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

const createEmailVerification = async (user) => {
  const token = jwt.sign({ sub: user.id, purpose: 'verify-email' }, process.env.JWT_SECRET, { expiresIn: '24h' });
  await db.query('UPDATE users SET email_verification_token_hash = $1 WHERE id = $2', [hashToken(token), user.id]);
  const frontendUrl = process.env.FRONTEND_URL || process.env.CORS_ORIGIN || 'http://localhost:3000';
  await queueEmail({
    userId: user.id,
    email: user.email,
    type: 'email_verification',
    payload: { verifyUrl: `${frontendUrl}/verify-email?token=${token}` }
  });
  return { message: 'Verification email queued.' };
};

const verifyEmail = async (token) => {
  const payload = jwt.verify(token, process.env.JWT_SECRET);
  if (payload.purpose !== 'verify-email') return null;
  const result = await db.query(
    `UPDATE users
     SET email_verified_at = NOW(), email_verification_token_hash = NULL
     WHERE id = $2 AND email_verification_token_hash = $1
     RETURNING id, name, email, role, created_at, email_verified_at`,
    [hashToken(token), payload.sub]
  );
  return result.rows[0];
};

const createTwoFactorSecret = async (userId) => {
  const secret = crypto.randomBytes(20).toString('hex');
  await db.query('UPDATE users SET two_factor_secret = $1, two_factor_enabled = FALSE WHERE id = $2', [secret, userId]);
  const otpauthUrl = `otpauth://totp/TaskFlow:${userId}?secret=${secret}&issuer=TaskFlow`;
  try {
    const qrcode = require('qrcode');
    return { secret, otpauthUrl, qrCode: await qrcode.toDataURL(otpauthUrl) };
  } catch {
    return { secret, otpauthUrl, qrCode: `data:text/plain;base64,${Buffer.from(otpauthUrl).toString('base64')}` };
  }
};

const totpCode = (secret, step = Math.floor(Date.now() / 30000)) => {
  const hmac = crypto.createHmac('sha1', Buffer.from(secret, 'hex')).update(String(step)).digest('hex');
  return String(parseInt(hmac.slice(-8), 16) % 1000000).padStart(6, '0');
};

const codeValidForSecret = (secret, code) =>
  [-1, 0, 1].some((offset) => totpCode(secret, Math.floor(Date.now() / 30000) + offset) === code);

const verifyTwoFactor = async ({ userId, code }) => {
  const result = await db.query('SELECT two_factor_secret FROM users WHERE id = $1', [userId]);
  const secret = result.rows[0]?.two_factor_secret;
  if (!secret) return false;
  const valid = codeValidForSecret(secret, code);
  if (valid) {
    await db.query('UPDATE users SET two_factor_enabled = TRUE, totp_enabled = TRUE, totp_secret = two_factor_secret WHERE id = $1', [userId]);
    const backupCodes = Array.from({ length: 8 }, () => crypto.randomBytes(5).toString('hex'));
    await db.query('DELETE FROM two_factor_backup_codes WHERE user_id = $1', [userId]);
    for (const backupCode of backupCodes) {
      await db.query('INSERT INTO two_factor_backup_codes (user_id, code_hash) VALUES ($1, $2)', [userId, hashToken(backupCode)]);
    }
    return { backupCodes };
  }
  return false;
};

const confirmTwoFactorLogin = async ({ userId, code }) => {
  const result = await db.query('SELECT two_factor_secret, totp_secret FROM users WHERE id = $1 AND deleted_at IS NULL', [userId]);
  const secret = result.rows[0]?.totp_secret || result.rows[0]?.two_factor_secret;
  if (!secret) return false;
  return codeValidForSecret(secret, code);
};

const oauthLogin = async ({ provider, providerId, email, name }) => {
  const account = await db.query(
    `SELECT u.id
     FROM oauth_accounts oa
     JOIN users u ON u.id = oa.user_id
     WHERE oa.provider = $1 AND oa.provider_id = $2`,
    [provider, providerId]
  );
  let existing = account.rows[0] ? await users.findById(account.rows[0].id) : await users.findByEmail(email);
  if (!existing) {
    const passwordHash = await bcrypt.hash(crypto.randomBytes(24).toString('hex'), 12);
    const created = await users.create({
      name: name || email.split('@')[0],
      email,
      passwordHash,
      role: 'Member'
    });
    existing = created;
  }
  await db.query(
    `INSERT INTO oauth_accounts (user_id, provider, provider_id)
     VALUES ($1, $2, $3)
     ON CONFLICT (provider, provider_id) DO NOTHING`,
    [existing.id, provider, providerId]
  );
  if (provider === 'google') await db.query('UPDATE users SET google_id = $1 WHERE id = $2', [providerId, existing.id]);
  await db.query('UPDATE users SET email_verified_at = COALESCE(email_verified_at, NOW()) WHERE id = $1', [existing.id]);
  return users.findById(existing.id);
};

const googleOAuth = async ({ idToken }) => {
  const decoded = JSON.parse(Buffer.from(idToken.split('.')[1] || '', 'base64url').toString('utf8'));
  if (!decoded.email) throw new Error('Invalid Google token');
  return oauthLogin({ provider: 'google', providerId: decoded.sub || decoded.email, email: decoded.email, name: decoded.name });
};

const githubOAuth = async ({ profile }) => {
  if (!profile?.email || !profile?.id) throw new Error('Invalid GitHub profile');
  return oauthLogin({ provider: 'github', providerId: profile.id, email: profile.email, name: profile.name || profile.username });
};

module.exports = {
  createEmailVerification,
  createTwoFactorSecret,
  confirmTwoFactorLogin,
  githubOAuth,
  googleOAuth,
  verifyEmail,
  verifyTwoFactor
};
