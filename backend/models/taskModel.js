const db = require('../db/pool');

const taskFields = `
  t.id, t.project_id, t.title, t.description, t.assigned_to, t.created_by,
  t.status, t.priority, t.due_date, t.created_at, t.updated_at,
  p.name AS project_name,
  assignee.name AS assignee_name,
  assignee.email AS assignee_email,
  creator.name AS creator_name
`;

const buildVisibleWhere = (user, baseIndex = 1) => {
  if (user.role === 'Admin') return { clause: '', params: [] };
  return {
    clause: `AND (t.assigned_to = $${baseIndex} OR t.project_id IN (
      SELECT project_id FROM project_members WHERE user_id = $${baseIndex}
    ))`,
    params: [user.id]
  };
};

const list = async ({ user, filters }) => {
  const params = [];
  const conditions = ['t.deleted_at IS NULL'];

  const visibility = buildVisibleWhere(user, params.length + 1);
  if (visibility.clause) {
    conditions.push(visibility.clause.replace(/^AND /, ''));
    params.push(...visibility.params);
  }

  ['project_id', 'status', 'priority', 'assigned_to'].forEach((field) => {
    if (filters[field]) {
      params.push(filters[field]);
      conditions.push(`t.${field} = $${params.length}`);
    }
  });

  if (filters.search) {
    params.push(`%${filters.search}%`);
    const ilikeParam = params.length;
    params.push(filters.search);
    conditions.push(`(
      t.search_vector @@ plainto_tsquery('english', $${params.length})
      OR t.title ILIKE $${ilikeParam}
      OR t.description ILIKE $${ilikeParam}
    )`);
  }

  const sortMap = {
    due_date_asc: 't.due_date ASC NULLS LAST, t.created_at DESC',
    due_date_desc: 't.due_date DESC NULLS LAST, t.created_at DESC',
    priority_high: "CASE t.priority WHEN 'High' THEN 1 WHEN 'Medium' THEN 2 WHEN 'Low' THEN 3 END, t.due_date ASC",
    created_desc: 't.created_at DESC'
  };
  const orderBy = sortMap[filters.sort] || `CASE WHEN t.status <> 'Done' AND t.due_date < CURRENT_DATE THEN 0 ELSE 1 END,
       t.due_date ASC,
       t.created_at DESC`;

  const result = await db.query(
    `SELECT ${taskFields}
     FROM tasks t
     JOIN projects p ON p.id = t.project_id
     LEFT JOIN users assignee ON assignee.id = t.assigned_to
     JOIN users creator ON creator.id = t.created_by
     WHERE ${conditions.join(' AND ')}
     ORDER BY ${orderBy}`,
    params
  );
  return result.rows;
};

const findById = async (id) => {
  const result = await db.query(
    `SELECT ${taskFields}
     FROM tasks t
     JOIN projects p ON p.id = t.project_id
     LEFT JOIN users assignee ON assignee.id = t.assigned_to
     JOIN users creator ON creator.id = t.created_by
     WHERE t.id = $1 AND t.deleted_at IS NULL`,
    [id]
  );
  return result.rows[0];
};

const create = async ({ projectId, parentTaskId = null, title, description, assignedTo, createdBy, status, priority, dueDate }) => {
  const result = await db.query(
    `INSERT INTO tasks (project_id, parent_task_id, title, description, assigned_to, created_by, status, priority, due_date)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING *`,
    [projectId, parentTaskId || null, title, description, assignedTo || null, createdBy, status, priority, dueDate]
  );
  return findById(result.rows[0].id);
};

const update = async ({ id, title, description, assignedTo, status, priority, dueDate }) => {
  const current = await findById(id);
  const result = await db.query(
    `UPDATE tasks
     SET title = $1, description = $2, assigned_to = $3, status = $4, priority = $5, due_date = $6
     WHERE id = $7 AND deleted_at IS NULL
     RETURNING id`,
    [title, description, assignedTo || null, status, priority, dueDate, id]
  );
  if (result.rows[0] && current) {
    const changes = [
      ['title', current.title, title],
      ['description', current.description, description],
      ['assigned_to', current.assigned_to, assignedTo || null],
      ['status', current.status, status],
      ['priority', current.priority, priority],
      ['due_date', String(current.due_date).slice(0, 10), String(dueDate).slice(0, 10)]
    ].filter(([, before, after]) => String(before ?? '') !== String(after ?? ''));
    for (const [field, before, after] of changes) {
      await db.query(
        `INSERT INTO task_history (task_id, project_id, user_id, field_name, old_value, new_value)
         VALUES ($1, $2, NULL, $3, $4, $5)`,
        [id, current.project_id, field, before, after]
      );
    }
  }
  return result.rows[0] ? findById(result.rows[0].id) : null;
};

const updateStatus = async ({ id, status }) => {
  const result = await db.query(
    `UPDATE tasks
     SET status = $1
     WHERE id = $2 AND deleted_at IS NULL
     RETURNING id`,
    [status, id]
  );
  return result.rows[0] ? findById(result.rows[0].id) : null;
};

const remove = async (id) => {
  const result = await db.query('UPDATE tasks SET deleted_at = NOW() WHERE id = $1 AND deleted_at IS NULL RETURNING id', [id]);
  return result.rows[0];
};

const dashboard = async (user) => {
  const params = [];
  let visibility = '';

  if (user.role !== 'Admin') {
    params.push(user.id);
    visibility = `AND (t.assigned_to = $1 OR t.project_id IN (
      SELECT project_id FROM project_members WHERE user_id = $1
    ))`;
  }

  const result = await db.query(
    `SELECT
       COUNT(*)::int AS total_tasks,
       COUNT(CASE WHEN status = 'Done' THEN 1 END)::int AS completed,
       COUNT(CASE WHEN status = 'In Progress' THEN 1 END)::int AS in_progress,
       COUNT(CASE WHEN status <> 'Done' AND due_date < CURRENT_DATE THEN 1 END)::int AS overdue,
       COUNT(CASE WHEN due_date = CURRENT_DATE AND status <> 'Done' THEN 1 END)::int AS due_today
     FROM tasks t
     WHERE t.deleted_at IS NULL
     ${visibility}`,
    params
  );
  return result.rows[0];
};

const dueToday = async (user) => {
  const params = [];
  let visibility = '';

  if (user.role !== 'Admin') {
    params.push(user.id);
    visibility = `AND (t.assigned_to = $1 OR t.project_id IN (
      SELECT project_id FROM project_members WHERE user_id = $1
    ))`;
  }

  const result = await db.query(
    `SELECT ${taskFields}
     FROM tasks t
     JOIN projects p ON p.id = t.project_id
     LEFT JOIN users assignee ON assignee.id = t.assigned_to
     JOIN users creator ON creator.id = t.created_by
     WHERE t.due_date = CURRENT_DATE
       AND t.status <> 'Done'
       AND t.deleted_at IS NULL
       ${visibility}
     ORDER BY t.priority DESC, t.created_at DESC`,
    params
  );

  return result.rows;
};

module.exports = {
  create,
  dashboard,
  dueToday,
  findById,
  list,
  remove,
  update,
  updateStatus
};
