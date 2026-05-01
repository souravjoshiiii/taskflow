const crypto = require('crypto');
const db = require('../db/pool');

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

const createSession = async ({ userId, token, req }) => {
  if (!req?.headers) return null;
  const result = await db.query(
    `INSERT INTO sessions (user_id, token_hash, device_info, ip_address)
     VALUES ($1, $2, $3, NULLIF($4, '')::inet)
     RETURNING id`,
    [userId, hashToken(token), req.headers['user-agent'] || 'unknown', req.ip || '']
  );
  return result.rows[0];
};

const touchSession = async ({ token }) => {
  const result = await db.query(
    `UPDATE sessions
     SET last_active_at = NOW()
     WHERE token_hash = $1 AND revoked_at IS NULL
     RETURNING id, user_id`,
    [hashToken(token)]
  );
  return result.rows[0];
};

const findActiveByToken = async (token) => {
  const result = await db.query(
    `SELECT id, user_id
     FROM sessions
     WHERE token_hash = $1 AND revoked_at IS NULL
     LIMIT 1`,
    [hashToken(token)]
  );
  return result.rows[0];
};

const revokeToken = async (token) => {
  await db.query('UPDATE sessions SET revoked_at = NOW() WHERE token_hash = $1', [hashToken(token)]);
};

const revokeAllForUser = async ({ userId, exceptToken = null }) => {
  const params = [userId];
  let except = '';
  if (exceptToken) {
    params.push(hashToken(exceptToken));
    except = 'AND token_hash <> $2';
  }
  await db.query(`UPDATE sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL ${except}`, params);
};

const listForUser = async (userId) => {
  const result = await db.query(
    `SELECT id, device_info, host(ip_address) AS ip_address, created_at, last_active_at
     FROM sessions
     WHERE user_id = $1 AND revoked_at IS NULL
     ORDER BY last_active_at DESC`,
    [userId]
  );
  return result.rows;
};

const revokeById = async ({ userId, sessionId }) => {
  const result = await db.query(
    'UPDATE sessions SET revoked_at = NOW() WHERE id = $1 AND user_id = $2 RETURNING id',
    [sessionId, userId]
  );
  return result.rows[0];
};

module.exports = {
  createSession,
  findActiveByToken,
  hashToken,
  listForUser,
  revokeAllForUser,
  revokeById,
  revokeToken,
  touchSession
};
