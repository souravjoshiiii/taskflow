const projects = require('../models/projectModel');
const activity = require('../models/activityModel');

const listProjects = async (req, res, next) => {
  try {
    const rows = await projects.listForUser(req.user);
    res.json({ projects: rows });
  } catch (error) {
    next(error);
  }
};

const getProject = async (req, res, next) => {
  try {
    const project = await projects.findForUser(req.params.id, req.user);
    if (!project) return res.status(404).json({ message: 'Project not found' });

    const members = await projects.members(project.id);
    return res.json({ project: { ...project, members } });
  } catch (error) {
    return next(error);
  }
};

const createProject = async (req, res, next) => {
  try {
    const project = await projects.create({
      name: req.body.name,
      description: req.body.description || '',
      createdBy: req.user.id
    });
    await activity.log({
      userId: req.user.id,
      projectId: project.id,
      action: `created project "${project.name}"`
    });
    res.status(201).json({ project });
  } catch (error) {
    next(error);
  }
};

const updateProject = async (req, res, next) => {
  try {
    const project = await projects.update({
      id: req.params.id,
      name: req.body.name,
      description: req.body.description || ''
    });
    if (!project) return res.status(404).json({ message: 'Project not found' });

    await activity.log({
      userId: req.user.id,
      projectId: project.id,
      action: `updated project "${project.name}"`
    });
    return res.json({ project });
  } catch (error) {
    return next(error);
  }
};

const deleteProject = async (req, res, next) => {
  try {
    const deleted = await projects.remove(req.params.id);
    if (!deleted) return res.status(404).json({ message: 'Project not found' });

    return res.json({ message: `Project deleted along with ${deleted.task_count || 0} tasks` });
  } catch (error) {
    return next(error);
  }
};

const inviteMember = async (req, res, next) => {
  try {
    const project = await projects.findForUser(req.params.id, { ...req.user, role: 'Admin' });
    if (!project) return res.status(404).json({ message: 'Project not found' });

    const member = await projects.addMember({
      projectId: req.params.id,
      userId: req.body.userId,
      role: req.body.role || 'Member'
    });

    await activity.log({
      userId: req.user.id,
      projectId: project.id,
      action: `added a member to "${project.name}"`
    });
    return res.status(201).json({ member });
  } catch (error) {
    if (error.code === '23503') {
      return res.status(404).json({ message: 'Project or user not found' });
    }
    return next(error);
  }
};

const removeMember = async (req, res, next) => {
  try {
    const removed = await projects.removeMember({
      projectId: req.params.id,
      userId: req.params.userId
    });
    if (!removed) return res.status(404).json({ message: 'Project member not found' });
    return res.status(204).send();
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  createProject,
  deleteProject,
  getProject,
  inviteMember,
  listProjects,
  removeMember,
  updateProject
};
