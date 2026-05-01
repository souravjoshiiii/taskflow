const db = require('../db/pool');
const { emitProject } = require('./realtimeService');

const ensureTaskAccess = async ({ user, taskId }) => {
  const result = await db.query(
    `SELECT t.id, t.project_id, t.title, t.status, t.created_at, t.due_date
     FROM tasks t
     JOIN projects p ON p.id = t.project_id
     LEFT JOIN project_members pm ON pm.project_id = t.project_id AND pm.user_id = $2
     WHERE t.id = $1
       AND t.deleted_at IS NULL
       AND p.deleted_at IS NULL
       AND ($3 = 'Admin' OR pm.user_id IS NOT NULL)`,
    [taskId, user.id, user.role]
  );
  return result.rows[0];
};

const ensureProjectAccess = async ({ user, projectId, minRole = 'Member' }) => {
  const result = await db.query(
    `SELECT p.id, p.name, p.created_by, pm.role AS project_role
     FROM projects p
     LEFT JOIN project_members pm ON pm.project_id = p.id AND pm.user_id = $2
     WHERE p.id = $1
       AND p.deleted_at IS NULL
       AND ($3 = 'Admin' OR pm.user_id IS NOT NULL)`,
    [projectId, user.id, user.role]
  );
  const project = result.rows[0];
  if (!project) return null;
  if (user.role === 'Admin') return project;
  const rank = { Viewer: 1, Member: 2, Admin: 3 };
  const actual = project.project_role || 'Member';
  return rank[actual] >= rank[minRole] ? project : null;
};

const listChecklist = async ({ user, taskId }) => {
  const task = await ensureTaskAccess({ user, taskId });
  if (!task) return null;
  const result = await db.query(
    `SELECT id, task_id, title, completed, position, created_at
     FROM checklist_items
     WHERE task_id = $1
     ORDER BY position ASC, created_at ASC`,
    [taskId]
  );
  return result.rows;
};

const createChecklistItem = async ({ user, taskId, title }) => {
  const task = await ensureTaskAccess({ user, taskId });
  if (!task) return null;
  const result = await db.query(
    `INSERT INTO checklist_items (task_id, title, position)
     VALUES ($1, $2, COALESCE((SELECT MAX(position) + 1 FROM checklist_items WHERE task_id = $1), 0))
     RETURNING id, task_id, title, completed, position, created_at`,
    [taskId, title]
  );
  emitProject(task.project_id, 'checklist:created', result.rows[0]);
  return result.rows[0];
};

const updateChecklistItem = async ({ user, taskId, itemId, title, completed }) => {
  const task = await ensureTaskAccess({ user, taskId });
  if (!task) return null;
  const result = await db.query(
    `UPDATE checklist_items
     SET title = COALESCE($3, title), completed = COALESCE($4, completed)
     WHERE id = $1 AND task_id = $2
     RETURNING id, task_id, title, completed, position, created_at`,
    [itemId, taskId, title ?? null, completed ?? null]
  );
  emitProject(task.project_id, 'checklist:updated', result.rows[0]);
  return result.rows[0];
};

const deleteChecklistItem = async ({ user, taskId, itemId }) => {
  const task = await ensureTaskAccess({ user, taskId });
  if (!task) return null;
  const result = await db.query('DELETE FROM checklist_items WHERE id = $1 AND task_id = $2 RETURNING id', [itemId, taskId]);
  emitProject(task.project_id, 'checklist:deleted', { id: itemId, task_id: taskId });
  return result.rows[0];
};

const reorderChecklist = async ({ user, taskId, orderedIds }) => {
  const task = await ensureTaskAccess({ user, taskId });
  if (!task) return null;
  const client = await db.getClient();
  try {
    await client.query('BEGIN');
    for (const [index, id] of orderedIds.entries()) {
      await client.query('UPDATE checklist_items SET position = $1 WHERE id = $2 AND task_id = $3', [index, id, taskId]);
    }
    await client.query('COMMIT');
    return listChecklist({ user, taskId });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

const dependencyWouldCycle = async ({ fromTaskId, toTaskId }) => {
  const result = await db.query(
    `WITH RECURSIVE graph AS (
       SELECT from_task_id, to_task_id FROM task_dependencies WHERE from_task_id = $1
       UNION
       SELECT td.from_task_id, td.to_task_id
       FROM task_dependencies td
       JOIN graph g ON g.to_task_id = td.from_task_id
     )
     SELECT 1 FROM graph WHERE to_task_id = $2 LIMIT 1`,
    [toTaskId, fromTaskId]
  );
  return Boolean(result.rows[0]);
};

const addDependency = async ({ user, fromTaskId, toTaskId, type = 'blocks' }) => {
  const fromTask = await ensureTaskAccess({ user, taskId: fromTaskId });
  const toTask = await ensureTaskAccess({ user, taskId: toTaskId });
  if (!fromTask || !toTask || fromTask.project_id !== toTask.project_id) return { status: 404 };
  if (fromTaskId === toTaskId || (await dependencyWouldCycle({ fromTaskId, toTaskId }))) return { status: 400, error: 'Circular dependency detected' };
  const result = await db.query(
    `INSERT INTO task_dependencies (from_task_id, to_task_id, type)
     VALUES ($1, $2, $3)
     ON CONFLICT (from_task_id, to_task_id, type) DO NOTHING
     RETURNING id, from_task_id, to_task_id, type, created_at`,
    [fromTaskId, toTaskId, type]
  );
  return { status: 201, dependency: result.rows[0] };
};

const listDependencies = async ({ user, taskId }) => {
  const task = await ensureTaskAccess({ user, taskId });
  if (!task) return null;
  const result = await db.query(
    `SELECT td.id, td.from_task_id, td.to_task_id, td.type,
            ft.title AS from_title, ft.status AS from_status,
            tt.title AS to_title, tt.status AS to_status
     FROM task_dependencies td
     JOIN tasks ft ON ft.id = td.from_task_id
     JOIN tasks tt ON tt.id = td.to_task_id
     WHERE td.from_task_id = $1 OR td.to_task_id = $1
     ORDER BY td.created_at DESC`,
    [taskId]
  );
  return result.rows;
};

const startTimer = async ({ user, taskId }) => {
  const task = await ensureTaskAccess({ user, taskId });
  if (!task) return null;
  await db.query('UPDATE time_logs SET ended_at = NOW(), duration_minutes = GREATEST(1, FLOOR(EXTRACT(EPOCH FROM (NOW() - started_at))/60)::int) WHERE task_id = $1 AND user_id = $2 AND ended_at IS NULL', [taskId, user.id]);
  const result = await db.query(
    `INSERT INTO time_logs (task_id, user_id, started_at)
     VALUES ($1, $2, NOW())
     RETURNING id, task_id, user_id, started_at, ended_at, duration_minutes, note, created_at`,
    [taskId, user.id]
  );
  return result.rows[0];
};

const stopTimer = async ({ user, taskId, note = null }) => {
  const task = await ensureTaskAccess({ user, taskId });
  if (!task) return null;
  const result = await db.query(
    `UPDATE time_logs
     SET ended_at = NOW(),
         duration_minutes = GREATEST(1, FLOOR(EXTRACT(EPOCH FROM (NOW() - started_at))/60)::int),
         note = COALESCE($3, note)
     WHERE task_id = $1 AND user_id = $2 AND ended_at IS NULL
     RETURNING id, task_id, user_id, started_at, ended_at, duration_minutes, note, created_at`,
    [taskId, user.id, note]
  );
  return result.rows[0];
};

const addManualTime = async ({ user, taskId, durationMinutes, note }) => {
  const task = await ensureTaskAccess({ user, taskId });
  if (!task) return null;
  const result = await db.query(
    `INSERT INTO time_logs (task_id, user_id, duration_minutes, note, started_at, ended_at)
     VALUES ($1, $2, $3, $4, NOW(), NOW())
     RETURNING id, task_id, user_id, started_at, ended_at, duration_minutes, note, created_at`,
    [taskId, user.id, durationMinutes, note || null]
  );
  return result.rows[0];
};

const listTime = async ({ user, taskId }) => {
  const task = await ensureTaskAccess({ user, taskId });
  if (!task) return null;
  const result = await db.query(
    `SELECT tl.id, tl.started_at, tl.ended_at, tl.duration_minutes, tl.note, tl.created_at,
            u.id AS user_id, u.name AS user_name
     FROM time_logs tl
     JOIN users u ON u.id = tl.user_id
     WHERE tl.task_id = $1
     ORDER BY tl.created_at DESC`,
    [taskId]
  );
  const total = result.rows.reduce((sum, row) => sum + Number(row.duration_minutes || 0), 0);
  return { logs: result.rows, totalMinutes: total };
};

const globalSearch = async ({ user, q, projectId = null, type = 'all', limit = 20 }) => {
  if (!q || !q.trim()) return [];
  const params = [user.id, user.role, q];
  const projectFilter = projectId ? 'AND t.project_id = $4' : '';
  if (projectId) params.push(projectId);
  const tasks = type === 'comments'
    ? []
    : (await db.query(
        `SELECT 'task' AS type, t.id, t.title, t.status, p.name AS project_name, ts_rank(t.search_vector, plainto_tsquery('english', $3)) AS rank
         FROM tasks t
         JOIN projects p ON p.id = t.project_id
         LEFT JOIN project_members pm ON pm.project_id = t.project_id AND pm.user_id = $1
         WHERE t.deleted_at IS NULL
           AND ($2 = 'Admin' OR pm.user_id IS NOT NULL)
           AND (t.search_vector @@ plainto_tsquery('english', $3) OR t.title ILIKE '%' || $3 || '%')
           ${projectFilter}
         ORDER BY rank DESC, t.updated_at DESC
         LIMIT $${params.length + 1}`,
        [...params, limit]
      )).rows;
  return tasks;
};

const bulkTasks = async ({ user, taskIds, action, value }) => {
  const access = await db.query(
    `SELECT t.id
     FROM tasks t
     LEFT JOIN project_members pm ON pm.project_id = t.project_id AND pm.user_id = $2
     WHERE t.id = ANY($1::uuid[]) AND t.deleted_at IS NULL AND ($3 = 'Admin' OR pm.user_id IS NOT NULL)`,
    [taskIds, user.id, user.role]
  );
  if (access.rows.length !== taskIds.length) return { status: 403, error: 'One or more tasks are not accessible' };

  const map = {
    updateStatus: ['status', ['Todo', 'In Progress', 'Done']],
    updatePriority: ['priority', ['Low', 'Medium', 'High']],
    updateAssignee: ['assigned_to', null]
  };
  if (action === 'delete') {
    const result = await db.query('UPDATE tasks SET deleted_at = NOW() WHERE id = ANY($1::uuid[]) RETURNING id', [taskIds]);
    return { updated: result.rows.length };
  }
  const rule = map[action];
  if (!rule) return { status: 400, error: 'Unsupported bulk action' };
  if (rule[1] && !rule[1].includes(value)) return { status: 400, error: 'Invalid bulk value' };
  const result = await db.query(`UPDATE tasks SET ${rule[0]} = $2 WHERE id = ANY($1::uuid[]) RETURNING id`, [taskIds, value || null]);
  return { updated: result.rows.length };
};

module.exports = {
  addDependency,
  addManualTime,
  bulkTasks,
  createChecklistItem,
  deleteChecklistItem,
  ensureProjectAccess,
  ensureTaskAccess,
  globalSearch,
  listChecklist,
  listDependencies,
  listTime,
  reorderChecklist,
  startTimer,
  stopTimer,
  updateChecklistItem
};
