const db = require('../db/pool');

const publicUserFields = 'id, name, email, role, created_at';

const findByEmail = async (email) => {
  const result = await db.query('SELECT * FROM users WHERE lower(email) = lower($1)', [email]);
  return result.rows[0];
};

const findById = async (id) => {
  const result = await db.query(`SELECT ${publicUserFields} FROM users WHERE id = $1`, [id]);
  return result.rows[0];
};

const create = async ({ name, email, passwordHash, role }) => {
  const result = await db.query(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES ($1, lower($2), $3, $4)
     RETURNING ${publicUserFields}`,
    [name, email, passwordHash, role]
  );
  return result.rows[0];
};

const list = async () => {
  const result = await db.query(
    `SELECT ${publicUserFields}
     FROM users
     ORDER BY name ASC`
  );
  return result.rows;
};

const updatePasswordByEmail = async ({ email, passwordHash }) => {
  const result = await db.query(
    `UPDATE users
     SET password_hash = $1
     WHERE lower(email) = lower($2)
     RETURNING ${publicUserFields}`,
    [passwordHash, email]
  );
  return result.rows[0];
};

module.exports = { create, findByEmail, findById, list, updatePasswordByEmail };
