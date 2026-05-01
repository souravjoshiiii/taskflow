require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const fs = require('fs');
const path = require('path');
const { Client } = require('pg');

const run = async () => {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL environment variable is required');
  }

  const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    ssl:
      process.env.NODE_ENV === 'production' || process.env.PGSSLMODE === 'require'
        ? { rejectUnauthorized: false }
        : false
  });

  await client.connect();
  await client.query(schema);
  await client.end();
  console.log('Database schema applied successfully.');
};

run().catch(async (error) => {
  const details = [
    error.message,
    error.code ? `code=${error.code}` : '',
    error.cause?.message ? `cause=${error.cause.message}` : ''
  ]
    .filter(Boolean)
    .join(' ');

  console.error(`Migration failed: ${details || 'Unable to connect to the database'}`);
  process.exit(1);
});
