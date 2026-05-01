const db = require('../db/pool');
const { logger } = require('../utils/logger');

const queueEmail = async ({ userId = null, email = null, type, payload = {}, runAt = null }) => {
  await db.query(
    `INSERT INTO notification_jobs (user_id, email, type, payload, run_at)
     VALUES ($1, $2, $3, $4, COALESCE($5, NOW()))`,
    [userId, email, type, payload, runAt]
  );
};

const processDue = async ({ limit = 20 } = {}) => {
  const result = await db.query(
    `UPDATE notification_jobs
     SET status = 'processing', attempts = attempts + 1
     WHERE id IN (
       SELECT id FROM notification_jobs
       WHERE status = 'queued' AND run_at <= NOW()
       ORDER BY run_at ASC
       LIMIT $1
       FOR UPDATE SKIP LOCKED
     )
     RETURNING *`,
    [limit]
  );

  result.rows.forEach((job) => {
    logger.info('notification_queued_for_delivery', { job_id: job.id, type: job.type, email: job.email });
  });

  return result.rows;
};

module.exports = { processDue, queueEmail };
