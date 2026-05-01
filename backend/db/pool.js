const { Pool } = require('pg');

const ssl =
  process.env.NODE_ENV === 'production'
    ? { rejectUnauthorized: false }
    : process.env.PGSSLMODE === 'require'
      ? { rejectUnauthorized: false }
      : false;

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl,
  max: Number(process.env.PG_POOL_MAX || 10),
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000
});

module.exports = {
  query: (text, params) => pool.query(text, params),
  getClient: () => pool.connect(),
  pool
};
