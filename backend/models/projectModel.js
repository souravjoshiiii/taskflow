const db = require('../db/pool');

const projectSelect = `
  SELECT p.id, p.name, p.description, p.created_by, p.created_at,
         creator.name AS creator_name,
         COUNT(DISTINCT pm.user_id)::int AS member_count,
         COUNT(DISTINCT t.id)::int AS task_count,
         COUNT(DISTINCT CASE WHEN t.status = 'Done' THEN t.id END)::int AS completed_count
  FROM projects p
  JOIN users creator ON creator.id = p.created_by
  LEFT JOIN project_members pm ON pm.project_id = p.id
  LEFT JOIN tasks t ON t.project_id = p.id AND t.deleted_at IS NULL
`;

const listForUser = async (user) => {
  const params = [];
  let where = '';

  if (user.role !== 'Admin') {
    params.push(user.id);
    where = 'WHERE p.deleted_at IS NULL AND p.id IN (SELECT project_id FROM project_members WHERE user_id = $1)';
  } else {
    where = 'WHERE p.deleted_at IS NULL';
  }

  const result = await db.query(
    `${projectSelect}
     ${where}
     GROUP BY p.id, creator.name
     ORDER BY p.created_at DESC`,
    params
  );
  return result.rows;
};

const findForUser = async (projectId, user) => {
  const params = [projectId];
  let visibility = '';

  if (user.role !== 'Admin') {
    params.push(user.id);
    visibility = 'AND p.id IN (SELECT project_id FROM project_members WHERE user_id = $2)';
  }

  const result = await db.query(
    `${projectSelect}
     WHERE p.id = $1 AND p.deleted_at IS NULL ${visibility}
     GROUP BY p.id, creator.name`,
    params
  );
  return result.rows[0];
};

const create = async ({ name, description, createdBy }) => {
  const client = await db.getClient();
  try {
    await client.query('BEGIN');
    const project = await client.query(
      `INSERT INTO projects (name, description, created_by)
       VALUES ($1, $2, $3)
       RETURNING id, name, description, created_by, created_at`,
      [name, description, createdBy]
    );
    await client.query(
      `INSERT INTO project_members (project_id, user_id, role)
       VALUES ($1, $2, 'Admin')
       ON CONFLICT (project_id, user_id) DO UPDATE SET role = EXCLUDED.role`,
      [project.rows[0].id, createdBy]
    );
    await client.query('COMMIT');
    return project.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

const update = async ({ id, name, description }) => {
  const result = await db.query(
    `UPDATE projects
     SET name = $1, description = $2
     WHERE id = $3
     RETURNING id, name, description, created_by, created_at`,
    [name, description, id]
  );
  return result.rows[0];
};

const remove = async (id) => {
  const client = await db.getClient();
  try {
    await client.query('BEGIN');
    const taskCount = await client.query('SELECT COUNT(*)::int AS count FROM tasks WHERE project_id = $1', [id]);
    await client.query('DELETE FROM activity_logs WHERE project_id = $1 OR task_id IN (SELECT id FROM tasks WHERE project_id = $1)', [id]);
    await client.query('DELETE FROM tasks WHERE project_id = $1', [id]);
    await client.query('DELETE FROM project_members WHERE project_id = $1', [id]);
    await client.query('DELETE FROM invites WHERE project_id = $1', [id]);
    const result = await client.query('DELETE FROM projects WHERE id = $1 RETURNING id', [id]);
    await client.query('COMMIT');
    return result.rows[0] ? { ...result.rows[0], task_count: taskCount.rows[0].count } : null;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

const addMember = async ({ projectId, userId, role = 'Member' }) => {
  const result = await db.query(
    `INSERT INTO project_members (project_id, user_id, role)
     VALUES ($1, $2, $3)
     ON CONFLICT (project_id, user_id) DO UPDATE SET role = EXCLUDED.role
     RETURNING project_id, user_id, role`,
    [projectId, userId, role]
  );
  return result.rows[0];
};

const removeMember = async ({ projectId, userId }) => {
  const client = await db.getClient();
  try {
    await client.query('BEGIN');
    await client.query(
      'UPDATE tasks SET assigned_to = NULL WHERE project_id = $1 AND assigned_to = $2',
      [projectId, userId]
    );
    const result = await client.query(
      'DELETE FROM project_members WHERE project_id = $1 AND user_id = $2 RETURNING project_id, user_id',
      [projectId, userId]
    );
    await client.query('COMMIT');
    return result.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

const members = async (projectId) => {
  const result = await db.query(
    `SELECT u.id, u.name, u.email, u.role AS account_role, pm.role AS project_role
     FROM project_members pm
     JOIN users u ON u.id = pm.user_id
     WHERE pm.project_id = $1
     ORDER BY u.name ASC`,
    [projectId]
  );
  return result.rows;
};

const isMember = async ({ projectId, userId }) => {
  const result = await db.query(
    'SELECT 1 FROM project_members WHERE project_id = $1 AND user_id = $2',
    [projectId, userId]
  );
  return Boolean(result.rows[0]);
};

module.exports = {
  addMember,
  create,
  findForUser,
  isMember,
  listForUser,
  members,
  remove,
  removeMember,
  update
};
