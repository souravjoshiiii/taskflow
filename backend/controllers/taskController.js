const tasks = require('../models/taskModel');
const projects = require('../models/projectModel');
const activity = require('../models/activityModel');

const canAccessTask = (task, user) => {
  if (!task) return false;
  if (user.role === 'Admin') return true;
  return task.assigned_to === user.id;
};

const canSeeProject = async (projectId, user) => {
  const project = await projects.findForUser(projectId, user);
  return Boolean(project);
};

const ensureProjectAssignee = async ({ projectId, assignedTo }) => {
  if (!assignedTo) return null;

  const isMember = await projects.isMember({ projectId, userId: assignedTo });
  if (!isMember) {
    const error = new Error('Assignee must be invited to the selected project before a task can be assigned');
    error.statusCode = 400;
    throw error;
  }

  return assignedTo;
};

const listTasks = async (req, res, next) => {
  try {
    const rows = await tasks.list({
      user: req.user,
      filters: {
        project_id: req.query.projectId,
        status: req.query.status,
        priority: req.query.priority,
        assigned_to: req.query.assignedTo,
        search: req.query.search,
        sort: req.query.sort
      }
    });
    res.json({ tasks: rows });
  } catch (error) {
    next(error);
  }
};

const createTask = async (req, res, next) => {
  try {
    const visible = await canSeeProject(req.body.projectId, req.user);
    if (!visible) return res.status(404).json({ message: 'Project not found' });

    if (req.user.role !== 'Admin') {
      return res.status(403).json({ message: 'Only admins can create tasks' });
    }

    const assignedTo = await ensureProjectAssignee({
      projectId: req.body.projectId,
      parentTaskId: req.body.parentTaskId,
      assignedTo: req.body.assignedTo
    });

    const task = await tasks.create({
      projectId: req.body.projectId,
      title: req.body.title,
      description: req.body.description || '',
      assignedTo,
      createdBy: req.user.id,
      status: req.body.status || 'Todo',
      priority: req.body.priority || 'Medium',
      dueDate: req.body.dueDate
    });

    await activity.log({
      userId: req.user.id,
      taskId: task.id,
      projectId: task.project_id,
      taskTitle: task.title,
      action: `created task "${task.title}"`
    });
    return res.status(201).json({ task });
  } catch (error) {
    if (error.code === '23503') {
      return res.status(404).json({ message: 'Project or assigned user not found' });
    }
    if (error.statusCode) {
      return res.status(error.statusCode).json({ message: error.message });
    }
    return next(error);
  }
};

const updateTask = async (req, res, next) => {
  try {
    if (req.user.role !== 'Admin') {
      return res.status(403).json({ message: 'Only admins can edit task details' });
    }

    const current = await tasks.findById(req.params.id);
    if (!current) return res.status(404).json({ message: 'Task not found' });

    const assignedTo = await ensureProjectAssignee({
      projectId: current.project_id,
      assignedTo: req.body.assignedTo
    });

    const task = await tasks.update({
      id: req.params.id,
      title: req.body.title,
      description: req.body.description || '',
      assignedTo,
      status: req.body.status,
      priority: req.body.priority,
      dueDate: req.body.dueDate
    });

    await activity.log({
      userId: req.user.id,
      taskId: task.id,
      projectId: task.project_id,
      taskTitle: task.title,
      action: `updated task "${task.title}"`
    });
    return res.json({ task });
  } catch (error) {
    if (error.code === '23503') {
      return res.status(404).json({ message: 'Assigned user not found' });
    }
    if (error.statusCode) {
      return res.status(error.statusCode).json({ message: error.message });
    }
    return next(error);
  }
};

const updateTaskStatus = async (req, res, next) => {
  try {
    const current = await tasks.findById(req.params.id);
    if (!current) return res.status(404).json({ message: 'Task not found' });

    if (!canAccessTask(current, req.user)) {
      return res.status(403).json({ message: 'You can only update your assigned tasks' });
    }

    const task = await tasks.updateStatus({
      id: req.params.id,
      status: req.body.status
    });

    await activity.log({
      userId: req.user.id,
      taskId: task.id,
      projectId: task.project_id,
      taskTitle: task.title,
      action: `moved "${task.title}" to ${task.status}`
    });
    return res.json({ task });
  } catch (error) {
    return next(error);
  }
};

const deleteTask = async (req, res, next) => {
  try {
    if (req.user.role !== 'Admin') {
      return res.status(403).json({ message: 'Only admins can delete tasks' });
    }

    const current = await tasks.findById(req.params.id);
    const deleted = await tasks.remove(req.params.id);
    if (!deleted) return res.status(404).json({ message: 'Task not found' });

    await activity.log({
      userId: req.user.id,
      projectId: current.project_id,
      taskTitle: current.title,
      action: `deleted task "${current.title}"`
    });
    return res.status(204).send();
  } catch (error) {
    return next(error);
  }
};

const dashboard = async (req, res, next) => {
  try {
    const [summary, dueToday, recentActivity] = await Promise.all([
      tasks.dashboard(req.user),
      tasks.dueToday(req.user),
      activity.recent({ userId: req.user.id, isAdmin: req.user.role === 'Admin' })
    ]);

    res.json({
      summary,
      dueToday,
      activity: recentActivity
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createTask,
  dashboard,
  deleteTask,
  listTasks,
  updateTask,
  updateTaskStatus
};
