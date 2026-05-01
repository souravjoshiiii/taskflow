const db = require('../db/pool');
const { queueEmail } = require('./notificationService');
const { emitProject } = require('./realtimeService');

const extractMentions = (body) => Array.from(new Set((body.match(/@([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/g) || []).map((value) => value.slice(1).toLowerCase())));

const addComment = async ({ taskId, parentCommentId = null, userId, body }) => {
  const task = await db.query('SELECT id, project_id, title FROM tasks WHERE id = $1 AND deleted_at IS NULL', [taskId]);
  if (!task.rows[0]) return null;
  const result = await db.query(
    `INSERT INTO comments (task_id, parent_comment_id, user_id, body)
     VALUES ($1, $2, $3, $4)
     RETURNING id, task_id, parent_comment_id, user_id, body, created_at`,
    [taskId, parentCommentId || null, userId, body]
  );

  const mentions = extractMentions(body);
  for (const email of mentions) {
    const user = await db.query('SELECT id, email FROM users WHERE lower(email) = lower($1)', [email]);
    if (user.rows[0]) {
      await db.query(
        'INSERT INTO mentions (comment_id, mentioned_user_id, created_by) VALUES ($1, $2, $3)',
        [result.rows[0].id, user.rows[0].id, userId]
      );
      await queueEmail({
        userId: user.rows[0].id,
        email: user.rows[0].email,
        type: 'mention',
        payload: { taskId, taskTitle: task.rows[0].title, commentId: result.rows[0].id }
      });
    }
  }

  emitProject(task.rows[0].project_id, 'comment:created', result.rows[0]);
  return result.rows[0];
};

const listComments = async ({ taskId, limit, offset }) => {
  const result = await db.query(
    `SELECT c.id, c.task_id, c.parent_comment_id, c.body, c.created_at,
            u.id AS user_id, u.name AS user_name
     FROM comments c
     LEFT JOIN users u ON u.id = c.user_id
     WHERE c.task_id = $1 AND c.deleted_at IS NULL
     ORDER BY c.created_at ASC
     LIMIT $2 OFFSET $3`,
    [taskId, limit, offset]
  );
  return result.rows;
};

const createAttachment = async ({ taskId, uploadedBy, fileName, mimeType, sizeBytes, storageKey, publicUrl }) => {
  const result = await db.query(
    `INSERT INTO attachments (task_id, uploaded_by, file_name, mime_type, size_bytes, storage_key, public_url)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id, task_id, file_name, mime_type, size_bytes, storage_key, public_url, created_at`,
    [taskId, uploadedBy, fileName, mimeType || null, sizeBytes || null, storageKey, publicUrl || null]
  );
  return result.rows[0];
};

const upsertLabel = async ({ projectId, name, color }) => {
  const result = await db.query(
    `INSERT INTO labels (project_id, name, color)
     VALUES ($1, $2, $3)
     ON CONFLICT (project_id, name) DO UPDATE SET color = EXCLUDED.color
     RETURNING id, project_id, name, color`,
    [projectId, name, color || '#2457d6']
  );
  return result.rows[0];
};

const setTaskLabels = async ({ taskId, labelIds }) => {
  await db.query('DELETE FROM task_labels WHERE task_id = $1', [taskId]);
  for (const labelId of labelIds) {
    await db.query('INSERT INTO task_labels (task_id, label_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [taskId, labelId]);
  }
};

const history = async ({ taskId, limit, offset }) => {
  const result = await db.query(
    `SELECT th.id, th.field_name, th.old_value, th.new_value, th.created_at, u.name AS actor_name
     FROM task_history th
     LEFT JOIN users u ON u.id = th.user_id
     WHERE th.task_id = $1
     ORDER BY th.created_at DESC
     LIMIT $2 OFFSET $3`,
    [taskId, limit, offset]
  );
  return result.rows;
};

module.exports = {
  addComment,
  createAttachment,
  history,
  listComments,
  setTaskLabels,
  upsertLabel
};
