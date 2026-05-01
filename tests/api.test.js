const test = require('node:test');
const assert = require('node:assert/strict');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
process.env.JWT_EXPIRES_IN = '1h';

const users = require('../backend/models/userModel');
const projects = require('../backend/models/projectModel');
const tasks = require('../backend/models/taskModel');
const activity = require('../backend/models/activityModel');
const authController = require('../backend/controllers/authController');
const projectController = require('../backend/controllers/projectController');
const taskController = require('../backend/controllers/taskController');

const state = {
  users: [],
  projects: [],
  members: [],
  tasks: [],
  activity: []
};

let seq = 0;
const id = (prefix) => `${prefix}-${++seq}`;
const now = () => new Date().toISOString();
const today = () => new Date().toISOString().slice(0, 10);
const yesterday = () => {
  const date = new Date();
  date.setDate(date.getDate() - 1);
  return date.toISOString().slice(0, 10);
};

const publicUser = (user) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role,
  created_at: user.created_at
});

const taskView = (task) => {
  const project = state.projects.find((row) => row.id === task.project_id);
  const assignee = state.users.find((row) => row.id === task.assigned_to);
  const creator = state.users.find((row) => row.id === task.created_by);
  return {
    ...task,
    project_name: project?.name,
    assignee_name: assignee?.name,
    assignee_email: assignee?.email,
    creator_name: creator?.name
  };
};

const projectView = (project) => {
  const projectTasks = state.tasks.filter((task) => task.project_id === project.id);
  return {
    ...project,
    creator_name: state.users.find((user) => user.id === project.created_by)?.name,
    member_count: state.members.filter((member) => member.project_id === project.id).length,
    task_count: projectTasks.length,
    completed_count: projectTasks.filter((task) => task.status === 'Done').length
  };
};

const visibleTasks = (user) =>
  user.role === 'Admin'
    ? state.tasks
    : state.tasks.filter(
        (task) =>
          task.assigned_to === user.id ||
          state.members.some((member) => member.project_id === task.project_id && member.user_id === user.id)
      );

const resetState = () => {
  seq = 0;
  state.users = [];
  state.projects = [];
  state.members = [];
  state.tasks = [];
  state.activity = [];
};

const installMocks = () => {
  users.findByEmail = async (email) => state.users.find((user) => user.email.toLowerCase() === email.toLowerCase());
  users.findById = async (userId) => {
    const user = state.users.find((row) => row.id === userId);
    return user ? publicUser(user) : undefined;
  };
  users.create = async ({ name, email, passwordHash, role }) => {
    const user = {
      id: id('user'),
      name,
      email: email.toLowerCase(),
      password_hash: passwordHash,
      role,
      created_at: now()
    };
    state.users.push(user);
    return publicUser(user);
  };
  users.list = async () => state.users.map(publicUser);

  activity.log = async ({ userId, taskId = null, projectId = null, taskTitle = null, action }) => {
    state.activity.push({
      id: id('activity'),
      user_id: userId,
      task_id: taskId,
      project_id: projectId,
      task_title: taskTitle,
      read_at: null,
      action,
      timestamp: now()
    });
  };
  activity.recent = async ({ userId, isAdmin, limit = 12 }) =>
    state.activity
      .filter((entry) => {
        if (isAdmin || !entry.task_id) return true;
        const task = state.tasks.find((row) => row.id === entry.task_id);
        return (
          task?.assigned_to === userId ||
          state.members.some((member) => member.project_id === task?.project_id && member.user_id === userId)
        );
      })
      .slice(-limit)
      .reverse()
      .map((entry) => {
        const actor = state.users.find((user) => user.id === entry.user_id);
        const task = state.tasks.find((row) => row.id === entry.task_id);
        const project = state.projects.find((row) => row.id === task?.project_id);
        return {
          ...entry,
          actor_name: actor?.name,
          task_title: task?.title,
          project_name: project?.name
        };
      });

  projects.listForUser = async (user) =>
    state.projects
      .filter(
        (project) =>
          user.role === 'Admin' ||
          state.members.some((member) => member.project_id === project.id && member.user_id === user.id)
      )
      .map(projectView);
  projects.findForUser = async (projectId, user) => {
    const project = state.projects.find((row) => row.id === projectId);
    if (!project) return undefined;
    const canSee =
      user.role === 'Admin' ||
      state.members.some((member) => member.project_id === projectId && member.user_id === user.id);
    return canSee ? projectView(project) : undefined;
  };
  projects.create = async ({ name, description, createdBy }) => {
    const project = {
      id: id('project'),
      name,
      description,
      created_by: createdBy,
      created_at: now()
    };
    state.projects.push(project);
    state.members.push({ project_id: project.id, user_id: createdBy, role: 'Admin' });
    return project;
  };
  projects.update = async ({ id: projectId, name, description }) => {
    const project = state.projects.find((row) => row.id === projectId);
    if (!project) return undefined;
    project.name = name;
    project.description = description;
    return project;
  };
  projects.remove = async (projectId) => {
    const index = state.projects.findIndex((row) => row.id === projectId);
    if (index === -1) return undefined;
    state.projects.splice(index, 1);
    state.members = state.members.filter((member) => member.project_id !== projectId);
    state.tasks = state.tasks.filter((task) => task.project_id !== projectId);
    return { id: projectId };
  };
  projects.addMember = async ({ projectId, userId, role = 'Member' }) => {
    if (!state.projects.some((project) => project.id === projectId) || !state.users.some((user) => user.id === userId)) {
      const error = new Error('foreign key violation');
      error.code = '23503';
      throw error;
    }
    const existing = state.members.find((member) => member.project_id === projectId && member.user_id === userId);
    if (existing) {
      existing.role = role;
      return existing;
    }
    const member = { project_id: projectId, user_id: userId, role };
    state.members.push(member);
    return member;
  };
  projects.removeMember = async ({ projectId, userId }) => {
    const index = state.members.findIndex((member) => member.project_id === projectId && member.user_id === userId);
    if (index === -1) return undefined;
    const [member] = state.members.splice(index, 1);
    return member;
  };
  projects.members = async (projectId) =>
    state.members
      .filter((member) => member.project_id === projectId)
      .map((member) => {
        const user = state.users.find((row) => row.id === member.user_id);
        return {
          id: user.id,
          name: user.name,
          email: user.email,
          account_role: user.role,
          project_role: member.role
        };
      });
  projects.isMember = async ({ projectId, userId }) =>
    state.members.some((member) => member.project_id === projectId && member.user_id === userId);

  tasks.list = async ({ user, filters }) =>
    visibleTasks(user)
      .filter((task) => !filters.project_id || task.project_id === filters.project_id)
      .filter((task) => !filters.status || task.status === filters.status)
      .filter((task) => !filters.priority || task.priority === filters.priority)
      .filter((task) => !filters.assigned_to || task.assigned_to === filters.assigned_to)
      .filter(
        (task) =>
          !filters.search ||
          `${task.title} ${task.description}`.toLowerCase().includes(String(filters.search).toLowerCase())
      )
      .map(taskView);
  tasks.findById = async (taskId) => {
    const task = state.tasks.find((row) => row.id === taskId);
    return task ? taskView(task) : undefined;
  };
  tasks.create = async ({ projectId, title, description, assignedTo, createdBy, status, priority, dueDate }) => {
    const task = {
      id: id('task'),
      project_id: projectId,
      title,
      description,
      assigned_to: assignedTo || null,
      created_by: createdBy,
      status,
      priority,
      due_date: dueDate,
      created_at: now(),
      updated_at: now()
    };
    state.tasks.push(task);
    return taskView(task);
  };
  tasks.update = async ({ id: taskId, title, description, assignedTo, status, priority, dueDate }) => {
    const task = state.tasks.find((row) => row.id === taskId);
    if (!task) return undefined;
    Object.assign(task, {
      title,
      description,
      assigned_to: assignedTo || null,
      status,
      priority,
      due_date: dueDate,
      updated_at: now()
    });
    return taskView(task);
  };
  tasks.updateStatus = async ({ id: taskId, status }) => {
    const task = state.tasks.find((row) => row.id === taskId);
    if (!task) return undefined;
    task.status = status;
    task.updated_at = now();
    return taskView(task);
  };
  tasks.remove = async (taskId) => {
    const index = state.tasks.findIndex((row) => row.id === taskId);
    if (index === -1) return undefined;
    state.tasks.splice(index, 1);
    return { id: taskId };
  };
  tasks.dashboard = async (user) => {
    const rows = visibleTasks(user);
    return {
      total_tasks: rows.length,
      completed: rows.filter((task) => task.status === 'Done').length,
      in_progress: rows.filter((task) => task.status === 'In Progress').length,
      overdue: rows.filter((task) => task.status !== 'Done' && task.due_date < today()).length,
      due_today: rows.filter((task) => task.status !== 'Done' && task.due_date === today()).length
    };
  };
  tasks.dueToday = async (user) =>
    visibleTasks(user)
      .filter((task) => task.status !== 'Done' && task.due_date === today())
      .map(taskView);
};

const mockResponse = () => ({
  statusCode: 200,
  body: undefined,
  status(code) {
    this.statusCode = code;
    return this;
  },
  cookie(name, value) {
    this.cookies = { ...(this.cookies || {}), [name]: value };
    return this;
  },
  clearCookie(name) {
    this.clearedCookie = name;
    return this;
  },
  json(payload) {
    this.body = payload;
    return this;
  },
  send(payload) {
    this.body = payload;
    return this;
  }
});

const invoke = async (handler, { body = {}, params = {}, query = {}, user = null } = {}) => {
  const req = { body, params, query, user };
  const res = mockResponse();
  let nextError = null;
  await handler(req, res, (error) => {
    nextError = error;
  });
  if (nextError) throw nextError;
  return res;
};

const signup = async ({ name, email, role }) => {
  const res = await invoke(authController.signup, {
    body: { name, email, password: 'Password123!', role }
  });
  assert.equal(res.statusCode, 201);
  assert.ok(res.cookies.token);
  assert.equal(res.body.user.email, email);
  assert.equal(res.body.user.role, role);
  assert.equal(JSON.stringify(res.body).includes('password_hash'), false);
  assert.equal(JSON.stringify(res.body).includes('token'), false);
  return res.body;
};

let admin;
let member;
let outsider;
let project;
let task;

test.before(() => {
  resetState();
  installMocks();
});

test('auth supports signup, login, duplicate checks, and invalid credentials', async () => {
  admin = await signup({ name: 'Admin Tester', email: 'admin@taskflow.test', role: 'Admin' });
  member = await signup({ name: 'Member Tester', email: 'member@taskflow.test', role: 'Member' });
  outsider = await signup({ name: 'Outsider Tester', email: 'outsider@taskflow.test', role: 'Member' });

  const duplicate = await invoke(authController.signup, {
    body: { name: 'Duplicate Admin', email: 'admin@taskflow.test', password: 'Password123!', role: 'Admin' }
  });
  assert.equal(duplicate.statusCode, 409);

  const login = await invoke(authController.login, {
    body: { email: 'admin@taskflow.test', password: 'Password123!' }
  });
  assert.equal(login.statusCode, 200);
  assert.ok(login.cookies.token);
  assert.equal(JSON.stringify(login.body).includes('password_hash'), false);
  assert.equal(JSON.stringify(login.body).includes('token'), false);

  const invalidLogin = await invoke(authController.login, {
    body: { email: 'admin@taskflow.test', password: 'wrong-password' }
  });
  assert.equal(invalidLogin.statusCode, 401);
});

test('projects support admin create/edit/delete, invites, and member visibility', async () => {
  const created = await invoke(projectController.createProject, {
    user: admin.user,
    body: { name: 'Recruitment Launch', description: 'A project used by the test suite' }
  });
  assert.equal(created.statusCode, 201);
  project = created.body.project;

  const updated = await invoke(projectController.updateProject, {
    user: admin.user,
    params: { id: project.id },
    body: { name: 'Recruitment Launch Updated', description: 'Updated project description' }
  });
  assert.equal(updated.statusCode, 200);
  assert.equal(updated.body.project.name, 'Recruitment Launch Updated');

  const invited = await invoke(projectController.inviteMember, {
    user: admin.user,
    params: { id: project.id },
    body: { userId: member.user.id, role: 'Member' }
  });
  assert.equal(invited.statusCode, 201);
  assert.equal(invited.body.member.user_id, member.user.id);

  const details = await invoke(projectController.getProject, {
    user: admin.user,
    params: { id: project.id }
  });
  assert.ok(details.body.project.members.some((row) => row.id === member.user.id));

  const memberProjects = await invoke(projectController.listProjects, { user: member.user });
  assert.ok(memberProjects.body.projects.some((row) => row.id === project.id));

  const outsiderProjects = await invoke(projectController.listProjects, { user: outsider.user });
  assert.ok(!outsiderProjects.body.projects.some((row) => row.id === project.id));
});

test('tasks enforce project-member assignment, member status-only updates, admin management, and filters', async () => {
  const invalidAssignee = await invoke(taskController.createTask, {
    user: admin.user,
    body: {
      projectId: project.id,
      title: 'Invalid assignee',
      description: 'Should fail because outsider is not a project member',
      assignedTo: outsider.user.id,
      status: 'Todo',
      priority: 'High',
      dueDate: today()
    }
  });
  assert.equal(invalidAssignee.statusCode, 400);

  const created = await invoke(taskController.createTask, {
    user: admin.user,
    body: {
      projectId: project.id,
      title: 'Ship dashboard',
      description: 'Validate all dashboard cards and activity',
      assignedTo: member.user.id,
      status: 'Todo',
      priority: 'High',
      dueDate: today()
    }
  });
  assert.equal(created.statusCode, 201);
  task = created.body.task;
  assert.equal(task.assigned_to, member.user.id);

  const overdue = await invoke(taskController.createTask, {
    user: admin.user,
    body: {
      projectId: project.id,
      title: 'Overdue follow-up',
      description: 'Used to verify overdue dashboard counting',
      assignedTo: member.user.id,
      status: 'Todo',
      priority: 'Low',
      dueDate: yesterday()
    }
  });
  assert.equal(overdue.statusCode, 201);

  const memberEdit = await invoke(taskController.updateTask, {
    user: member.user,
    params: { id: task.id },
    body: {
      title: 'Member edit attempt',
      description: 'Should fail',
      assignedTo: member.user.id,
      status: 'In Progress',
      priority: 'Medium',
      dueDate: today()
    }
  });
  assert.equal(memberEdit.statusCode, 403);

  const outsiderStatus = await invoke(taskController.updateTaskStatus, {
    user: outsider.user,
    params: { id: task.id },
    body: { status: 'In Progress' }
  });
  assert.equal(outsiderStatus.statusCode, 403);

  const memberStatus = await invoke(taskController.updateTaskStatus, {
    user: member.user,
    params: { id: task.id },
    body: { status: 'In Progress' }
  });
  assert.equal(memberStatus.statusCode, 200);
  assert.equal(memberStatus.body.task.status, 'In Progress');

  const byStatus = await invoke(taskController.listTasks, { user: admin.user, query: { status: 'In Progress' } });
  assert.ok(byStatus.body.tasks.some((row) => row.id === task.id));

  const byPriority = await invoke(taskController.listTasks, { user: admin.user, query: { priority: 'High' } });
  assert.ok(byPriority.body.tasks.some((row) => row.id === task.id));

  const byAssignee = await invoke(taskController.listTasks, { user: admin.user, query: { assignedTo: member.user.id } });
  assert.ok(byAssignee.body.tasks.some((row) => row.id === task.id));

  const bySearch = await invoke(taskController.listTasks, { user: admin.user, query: { search: 'Ship dashboard' } });
  assert.ok(bySearch.body.tasks.some((row) => row.id === task.id));

  const adminEdit = await invoke(taskController.updateTask, {
    user: admin.user,
    params: { id: task.id },
    body: {
      title: 'Ship dashboard polished',
      description: 'Admin can manage every task detail',
      assignedTo: member.user.id,
      status: 'Done',
      priority: 'Medium',
      dueDate: today()
    }
  });
  assert.equal(adminEdit.statusCode, 200);
  assert.equal(adminEdit.body.task.status, 'Done');
  assert.equal(adminEdit.body.task.priority, 'Medium');
});

test('dashboard exposes summary cards, due today, recent activity, overdue counts, and project progress inputs', async () => {
  const dashboard = await invoke(taskController.dashboard, { user: admin.user });
  assert.equal(dashboard.statusCode, 200);
  assert.equal(dashboard.body.summary.total_tasks, 2);
  assert.equal(dashboard.body.summary.completed, 1);
  assert.equal(dashboard.body.summary.overdue, 1);
  assert.ok(Array.isArray(dashboard.body.dueToday));
  assert.ok(Array.isArray(dashboard.body.activity));
  assert.ok(dashboard.body.activity.some((row) => row.action.includes('task')));

  const rows = await invoke(projectController.listProjects, { user: admin.user });
  const row = rows.body.projects.find((candidate) => candidate.id === project.id);
  assert.equal(row.task_count, 2);
  assert.equal(row.completed_count, 1);
});

test('admin can delete tasks and projects', async () => {
  const deletedTask = await invoke(taskController.deleteTask, {
    user: admin.user,
    params: { id: task.id }
  });
  assert.equal(deletedTask.statusCode, 204);

  const deletedProject = await invoke(projectController.deleteProject, {
    user: admin.user,
    params: { id: project.id }
  });
  assert.equal(deletedProject.statusCode, 200);
  assert.match(deletedProject.body.message, /Project deleted/);
});
