const crypto = require('crypto');
const db = require('../db/pool');

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

const create = async ({ email, token }) => {
  const tokenHash = hashToken(token);
  await db.query('DELETE FROM password_resets WHERE lower(email) = lower($1)', [email]);
  await db.query(
    `INSERT INTO password_resets (email, token_hash, expires_at)
     VALUES (lower($1), $2, NOW() + INTERVAL '15 minutes')`,
    [email, tokenHash]
  );
};

const findValid = async (token) => {
  const result = await db.query(
    `SELECT id, email
     FROM password_resets
     WHERE token_hash = $1 AND expires_at > NOW()
     ORDER BY created_at DESC
     LIMIT 1`,
    [hashToken(token)]
  );
  return result.rows[0];
};

const removeForEmail = async (email) => {
  await db.query('DELETE FROM password_resets WHERE lower(email) = lower($1)', [email]);
};

module.exports = { create, findValid, removeForEmail };
