const db = require('../db/pool');
const platform = require('../services/platformService');
const sessions = require('../services/sessionService');

const notFound = (res, label = 'Resource') => res.status(404).json({ error: `${label} not found` });

const listSessions = async (req, res, next) => {
  try {
    res.json({ sessions: await sessions.listForUser(req.user.id) });
  } catch (error) {
    next(error);
  }
};

const revokeSession = async (req, res, next) => {
  try {
    const result = await sessions.revokeById({ userId: req.user.id, sessionId: req.params.id });
    if (!result) return notFound(res, 'Session');
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

const revokeOtherSessions = async (req, res, next) => {
  try {
    await sessions.revokeAllForUser({ userId: req.user.id, exceptToken: req.cookies?.token });
    res.json({ message: 'Other sessions have been signed out.' });
  } catch (error) {
    next(error);
  }
};

const listChecklist = async (req, res, next) => {
  try {
    const items = await platform.listChecklist({ user: req.user, taskId: req.params.id });
    if (!items) return notFound(res, 'Task');
    res.json({ checklist: items });
  } catch (error) {
    next(error);
  }
};

const createChecklist = async (req, res, next) => {
  try {
    const item = await platform.createChecklistItem({ user: req.user, taskId: req.params.id, title: req.body.title });
    if (!item) return notFound(res, 'Task');
    res.status(201).json({ item });
  } catch (error) {
    next(error);
  }
};

const updateChecklist = async (req, res, next) => {
  try {
    const item = await platform.updateChecklistItem({
      user: req.user,
      taskId: req.params.id,
      itemId: req.params.itemId,
      title: req.body.title,
      completed: req.body.completed
    });
    if (!item) return notFound(res, 'Checklist item');
    res.json({ item });
  } catch (error) {
    next(error);
  }
};

const deleteChecklist = async (req, res, next) => {
  try {
    const item = await platform.deleteChecklistItem({ user: req.user, taskId: req.params.id, itemId: req.params.itemId });
    if (!item) return notFound(res, 'Checklist item');
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

const reorderChecklist = async (req, res, next) => {
  try {
    const checklist = await platform.reorderChecklist({ user: req.user, taskId: req.params.id, orderedIds: req.body.orderedIds });
    if (!checklist) return notFound(res, 'Task');
    res.json({ checklist });
  } catch (error) {
    next(error);
  }
};

const addDependency = async (req, res, next) => {
  try {
    const result = await platform.addDependency({
      user: req.user,
      fromTaskId: req.params.id,
      toTaskId: req.body.toTaskId,
      type: req.body.type || 'blocks'
    });
    if (result.status === 404) return notFound(res, 'Task');
    if (result.status === 400) return res.status(400).json({ error: result.error });
    res.status(201).json({ dependency: result.dependency });
  } catch (error) {
    next(error);
  }
};

const listDependencies = async (req, res, next) => {
  try {
    const dependencies = await platform.listDependencies({ user: req.user, taskId: req.params.id });
    if (!dependencies) return notFound(res, 'Task');
    res.json({ dependencies });
  } catch (error) {
    next(error);
  }
};

const startTime = async (req, res, next) => {
  try {
    const log = await platform.startTimer({ user: req.user, taskId: req.params.id });
    if (!log) return notFound(res, 'Task');
    res.status(201).json({ log });
  } catch (error) {
    next(error);
  }
};

const stopTime = async (req, res, next) => {
  try {
    const log = await platform.stopTimer({ user: req.user, taskId: req.params.id, note: req.body.note });
    if (!log) return notFound(res, 'Open timer');
    res.json({ log });
  } catch (error) {
    next(error);
  }
};

const manualTime = async (req, res, next) => {
  try {
    const log = await platform.addManualTime({
      user: req.user,
      taskId: req.params.id,
      durationMinutes: req.body.durationMinutes,
      note: req.body.note
    });
    if (!log) return notFound(res, 'Task');
    res.status(201).json({ log });
  } catch (error) {
    next(error);
  }
};

const listTime = async (req, res, next) => {
  try {
    const time = await platform.listTime({ user: req.user, taskId: req.params.id });
    if (!time) return notFound(res, 'Task');
    res.json(time);
  } catch (error) {
    next(error);
  }
};

const search = async (req, res, next) => {
  try {
    const results = await platform.globalSearch({
      user: req.user,
      q: req.query.q || '',
      projectId: req.query.projectId || null,
      type: req.query.type || 'all'
    });
    res.json({ results });
  } catch (error) {
    next(error);
  }
};

const bulkTasks = async (req, res, next) => {
  try {
    const result = await platform.bulkTasks({
      user: req.user,
      taskIds: req.body.taskIds,
      action: req.body.action,
      value: req.body.value
    });
    if (result.status) return res.status(result.status).json({ error: result.error });
    res.json(result);
  } catch (error) {
    next(error);
  }
};

const createMilestone = async (req, res, next) => {
  try {
    const project = await platform.ensureProjectAccess({ user: req.user, projectId: req.params.id, minRole: 'Member' });
    if (!project) return notFound(res, 'Project');
    const result = await db.query(
      `INSERT INTO milestones (project_id, title, due_date, status)
       VALUES ($1, $2, $3, COALESCE($4, 'open'))
       RETURNING id, project_id, title, due_date, status, created_at`,
      [req.params.id, req.body.title, req.body.dueDate || null, req.body.status || 'open']
    );
    res.status(201).json({ milestone: result.rows[0] });
  } catch (error) {
    next(error);
  }
};

const listMilestones = async (req, res, next) => {
  try {
    const project = await platform.ensureProjectAccess({ user: req.user, projectId: req.params.id });
    if (!project) return notFound(res, 'Project');
    const result = await db.query(
      `SELECT m.id, m.project_id, m.title, m.due_date, m.status, m.created_at,
              COUNT(t.id)::int AS task_count,
              COUNT(CASE WHEN t.status = 'Done' THEN 1 END)::int AS completed_count
       FROM milestones m
       LEFT JOIN tasks t ON t.milestone_id = m.id AND t.deleted_at IS NULL
       WHERE m.project_id = $1
       GROUP BY m.id
       ORDER BY m.due_date ASC NULLS LAST, m.created_at DESC`,
      [req.params.id]
    );
    res.json({ milestones: result.rows });
  } catch (error) {
    next(error);
  }
};

const projectStats = async (req, res, next) => {
  try {
    const project = await platform.ensureProjectAccess({ user: req.user, projectId: req.params.id });
    if (!project) return notFound(res, 'Project');
    const [status, priority, assignee, velocity] = await Promise.all([
      db.query('SELECT status, COUNT(*)::int AS count FROM tasks WHERE project_id = $1 AND deleted_at IS NULL GROUP BY status', [req.params.id]),
      db.query('SELECT priority, COUNT(*)::int AS count FROM tasks WHERE project_id = $1 AND deleted_at IS NULL GROUP BY priority', [req.params.id]),
      db.query(`SELECT COALESCE(u.name, 'Unassigned') AS assignee, COUNT(t.id)::int AS count
                FROM tasks t LEFT JOIN users u ON u.id = t.assigned_to
                WHERE t.project_id = $1 AND t.deleted_at IS NULL GROUP BY u.name`, [req.params.id]),
      db.query(`SELECT date_trunc('week', updated_at)::date AS week, COUNT(*)::int AS done
                FROM tasks
                WHERE project_id = $1 AND status = 'Done' AND updated_at >= NOW() - INTERVAL '8 weeks'
                GROUP BY week ORDER BY week ASC`, [req.params.id])
    ]);
    res.json({ tasksByStatus: status.rows, tasksByPriority: priority.rows, tasksByAssignee: assignee.rows, velocity: velocity.rows });
  } catch (error) {
    next(error);
  }
};

const workload = async (req, res, next) => {
  try {
    const project = await platform.ensureProjectAccess({ user: req.user, projectId: req.params.id });
    if (!project) return notFound(res, 'Project');
    const result = await db.query(
      `SELECT COALESCE(u.name, 'Unassigned') AS assignee, t.status, COUNT(t.id)::int AS count
       FROM tasks t
       LEFT JOIN users u ON u.id = t.assigned_to
       WHERE t.project_id = $1 AND t.deleted_at IS NULL
       GROUP BY u.name, t.status
       ORDER BY assignee ASC`,
      [req.params.id]
    );
    res.json({ workload: result.rows });
  } catch (error) {
    next(error);
  }
};

const overdueReport = async (req, res, next) => {
  try {
    const params = [req.user.id, req.user.role];
    let projectClause = '';
    if (req.query.projectId) {
      params.push(req.query.projectId);
      projectClause = `AND t.project_id = $${params.length}`;
    }
    const result = await db.query(
      `SELECT t.id, t.title, t.status, t.priority, t.due_date, p.name AS project_name, u.name AS assignee_name
       FROM tasks t
       JOIN projects p ON p.id = t.project_id
       LEFT JOIN users u ON u.id = t.assigned_to
       LEFT JOIN project_members pm ON pm.project_id = t.project_id AND pm.user_id = $1
       WHERE t.deleted_at IS NULL
         AND t.status <> 'Done'
         AND t.due_date < CURRENT_DATE
         AND ($2 = 'Admin' OR pm.user_id IS NOT NULL)
         ${projectClause}
       ORDER BY t.due_date ASC`,
      params
    );
    res.json({ tasks: result.rows });
  } catch (error) {
    next(error);
  }
};

const notifications = async (req, res, next) => {
  try {
    const limit = Math.min(parseInt(req.query.limit, 10) || 20, 100);
    const offset = ((parseInt(req.query.page, 10) || 1) - 1) * limit;
    const result = await db.query(
      `SELECT id, type, title, body, entity_type, entity_id, read_at, created_at
       FROM notifications
       WHERE user_id = $1
       ORDER BY read_at NULLS FIRST, created_at DESC
       LIMIT $2 OFFSET $3`,
      [req.user.id, limit, offset]
    );
    res.json({ notifications: result.rows });
  } catch (error) {
    next(error);
  }
};

const readNotification = async (req, res, next) => {
  try {
    const result = await db.query(
      'UPDATE notifications SET read_at = COALESCE(read_at, NOW()) WHERE id = $1 AND user_id = $2 RETURNING id',
      [req.params.id, req.user.id]
    );
    if (!result.rows[0]) return notFound(res, 'Notification');
    res.json({ message: 'Notification marked as read.' });
  } catch (error) {
    next(error);
  }
};

const readAllNotifications = async (req, res, next) => {
  try {
    await db.query('UPDATE notifications SET read_at = COALESCE(read_at, NOW()) WHERE user_id = $1', [req.user.id]);
    res.json({ message: 'All notifications marked as read.' });
  } catch (error) {
    next(error);
  }
};

const preferences = async (req, res, next) => {
  try {
    const result = await db.query('SELECT event_type, in_app, email FROM notification_preferences WHERE user_id = $1 ORDER BY event_type', [req.user.id]);
    res.json({ preferences: result.rows });
  } catch (error) {
    next(error);
  }
};

const upsertPreference = async (req, res, next) => {
  try {
    const result = await db.query(
      `INSERT INTO notification_preferences (user_id, event_type, in_app, email)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, event_type) DO UPDATE SET in_app = EXCLUDED.in_app, email = EXCLUDED.email
       RETURNING event_type, in_app, email`,
      [req.user.id, req.body.eventType, req.body.inApp, req.body.email]
    );
    res.json({ preference: result.rows[0] });
  } catch (error) {
    next(error);
  }
};

const accountExport = async (req, res, next) => {
  try {
    const result = await db.query(
      'INSERT INTO account_export_jobs (user_id) VALUES ($1) RETURNING id, status, created_at',
      [req.user.id]
    );
    res.status(202).json({ exportJob: result.rows[0] });
  } catch (error) {
    next(error);
  }
};

const deleteAccount = async (req, res, next) => {
  const client = await db.getClient();
  try {
    await client.query('BEGIN');
    await client.query('INSERT INTO account_export_jobs (user_id) VALUES ($1)', [req.user.id]);
    await client.query('DELETE FROM project_members WHERE user_id = $1', [req.user.id]);
    await client.query('UPDATE tasks SET assigned_to = NULL WHERE assigned_to = $1', [req.user.id]);
    await client.query(
      `UPDATE users
       SET name = 'Deleted User',
           email = encode(digest(email, 'sha256'), 'hex') || '@deleted.local',
           username = NULL,
           deleted_at = NOW()
       WHERE id = $1`,
      [req.user.id]
    );
    await client.query('COMMIT');
    res.json({ message: 'Account queued for export and anonymized.' });
  } catch (error) {
    await client.query('ROLLBACK');
    next(error);
  } finally {
    client.release();
  }
};

module.exports = {
  accountExport,
  addDependency,
  bulkTasks,
  createChecklist,
  createMilestone,
  deleteAccount,
  deleteChecklist,
  listChecklist,
  listDependencies,
  listMilestones,
  listSessions,
  listTime,
  manualTime,
  notifications,
  overdueReport,
  preferences,
  projectStats,
  readAllNotifications,
  readNotification,
  reorderChecklist,
  revokeOtherSessions,
  revokeSession,
  search,
  startTime,
  stopTime,
  updateChecklist,
  upsertPreference,
  workload
};
