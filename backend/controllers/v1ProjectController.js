const projects = require('../models/projectModel');
const db = require('../db/pool');
const platform = require('../services/platformService');

const archiveProject = async (req, res, next) => {
  try {
    const project = await projects.findForUser(req.params.id, req.user);
    if (!project) return res.status(404).json({ error: 'Project not found' });
    const result = await db.query(
      `UPDATE projects
       SET archived_at = COALESCE(archived_at, NOW())
       WHERE id = $1
       RETURNING id, name, archived_at`,
      [req.params.id]
    );
    res.json({ project: result.rows[0] });
  } catch (error) {
    next(error);
  }
};

const restoreProject = async (req, res, next) => {
  try {
    const result = await db.query(
      `UPDATE projects SET archived_at = NULL WHERE id = $1 RETURNING id, name, archived_at`,
      [req.params.id]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'Project not found' });
    res.json({ project: result.rows[0] });
  } catch (error) {
    next(error);
  }
};

const projectViews = async (req, res) => {
  res.json({
    views: [
      { id: 'kanban', name: 'Kanban', columns: ['Todo', 'In Progress', 'Done'] },
      { id: 'list', name: 'List', columns: ['Title', 'Assignee', 'Priority', 'Status', 'Due date'] }
    ]
  });
};

const duplicateProject = async (req, res, next) => {
  const client = await db.getClient();
  try {
    const source = await projects.findForUser(req.params.id, req.user);
    if (!source) return res.status(404).json({ error: 'Project not found' });
    await client.query('BEGIN');
    const project = await client.query(
      `INSERT INTO projects (name, description, created_by)
       SELECT name || ' Copy', description, $2
       FROM projects
       WHERE id = $1
       RETURNING id, name, description, created_by, created_at`,
      [req.params.id, req.user.id]
    );
    await client.query(
      `INSERT INTO project_members (project_id, user_id, role)
       VALUES ($1, $2, 'Admin')
       ON CONFLICT (project_id, user_id) DO UPDATE SET role = EXCLUDED.role`,
      [project.rows[0].id, req.user.id]
    );
    await client.query(
      `INSERT INTO tasks (project_id, title, description, created_by, status, priority, due_date)
       SELECT $2, title, description, $3, 'Todo', priority, CURRENT_DATE + INTERVAL '7 days'
       FROM tasks
       WHERE project_id = $1 AND deleted_at IS NULL`,
      [req.params.id, project.rows[0].id, req.user.id]
    );
    await client.query('COMMIT');
    res.status(201).json({ project: project.rows[0] });
  } catch (error) {
    await client.query('ROLLBACK');
    next(error);
  } finally {
    client.release();
  }
};

const listMilestones = (req, res, next) => platformController('listMilestones', req, res, next);
const createMilestone = (req, res, next) => platformController('createMilestone', req, res, next);
const projectStats = (req, res, next) => platformController('projectStats', req, res, next);
const workload = (req, res, next) => platformController('workload', req, res, next);

const platformController = (name, req, res, next) => {
  const controller = require('./v1PlatformController');
  return controller[name](req, res, next);
};

module.exports = {
  archiveProject,
  createMilestone,
  duplicateProject,
  listMilestones,
  projectStats,
  projectViews,
  restoreProject,
  workload
};
