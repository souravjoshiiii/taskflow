const db = require('../db/pool');

const log = async ({ userId, taskId = null, projectId = null, taskTitle = null, action }) => {
  await db.query(
    `INSERT INTO activity_logs (user_id, task_id, project_id, task_title, action)
     VALUES ($1, $2, $3, $4, $5)`,
    [userId, taskId, projectId, taskTitle, action]
  );
};

const recent = async ({ userId, isAdmin, limit = 12 }) => {
  const params = [limit];
  let visibility = '';

  if (!isAdmin) {
    params.push(userId);
    visibility = `
      WHERE al.project_id IN (
        SELECT project_id FROM project_members WHERE user_id = $2
      )
      OR t.assigned_to = $2
      OR t.project_id IN (SELECT project_id FROM project_members WHERE user_id = $2)
    `;
  }

  const result = await db.query(
    `SELECT al.id, al.action, al.timestamp, al.task_id, al.project_id, al.task_title, al.read_at,
            u.name AS actor_name,
            COALESCE(t.title, al.task_title) AS task_title,
            p.name AS project_name
     FROM activity_logs al
     LEFT JOIN users u ON u.id = al.user_id
     LEFT JOIN tasks t ON t.id = al.task_id
     LEFT JOIN projects p ON p.id = COALESCE(al.project_id, t.project_id)
     ${visibility}
     ORDER BY al.timestamp DESC
     LIMIT $1`,
    params
  );

  return result.rows;
};

const markRead = async ({ id, userId }) => {
  const result = await db.query(
    `UPDATE activity_logs al
     SET read_at = NOW()
     WHERE al.id = $1
       AND (
         al.project_id IN (SELECT project_id FROM project_members WHERE user_id = $2)
         OR al.task_id IN (
           SELECT t.id FROM tasks t
           WHERE t.assigned_to = $2 OR t.project_id IN (SELECT project_id FROM project_members WHERE user_id = $2)
         )
       )
     RETURNING id`,
    [id, userId]
  );
  return result.rows[0];
};

const markAllRead = async ({ userId }) => {
  await db.query(
    `UPDATE activity_logs al
     SET read_at = NOW()
     WHERE al.project_id IN (SELECT project_id FROM project_members WHERE user_id = $1)
       OR al.task_id IN (
         SELECT t.id FROM tasks t
         WHERE t.assigned_to = $1 OR t.project_id IN (SELECT project_id FROM project_members WHERE user_id = $1)
       )`,
    [userId]
  );
};

module.exports = { log, markAllRead, markRead, recent };
