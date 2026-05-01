const state = {
  user: null,
  projects: [],
  projectMembers: {},
  tasks: [],
  users: [],
  activity: [],
  view: 'dashboard',
  submitting: new Set(),
  searchTimer: null
  , verifyingEmail: false
  , projectView: 'list'
};

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => Array.from(document.querySelectorAll(selector));

const api = async (path, options = {}) => {
  setLoading(true);
  try {
    const response = await fetch(`/api${path}`, {
      ...options,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      }
    });

    if (response.status === 204) return null;
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401 && state.user && !options.skipAuthRedirect) {
        await logout('Your session expired. Please log in again.');
      }
      const message = data.errors?.map((error) => error.message || error).join(', ') || data.error || data.message || 'Request failed';
      throw new Error(message);
    }
    return data;
  } finally {
    setLoading(false);
  }
};

const setLoading = (loading) => $('#loadingBar')?.classList.toggle('hidden', !loading);

const toast = (message) => {
  const stack = $('#toastStack') || $('#toast');
  if (!stack) return;
  if (stack.id === 'toast') {
    stack.textContent = message;
    stack.classList.add('show');
    window.setTimeout(() => stack.classList.remove('show'), 2800);
    return;
  }
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  stack.appendChild(el);
  window.setTimeout(() => el.remove(), 4000);
};

const formatDate = (value) => {
  if (!value) return 'No date';
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(value));
};

const dateInputValue = (value) => {
  if (!value) return '';
  return new Date(value).toISOString().slice(0, 10);
};

const isOverdue = (task) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(task.due_date);
  due.setHours(0, 0, 0, 0);
  return task.status !== 'Done' && due < today;
};

const normalizeClass = (value) => String(value).replace(/\s+/g, '-');

const authPayload = (form) => Object.fromEntries(new FormData(form).entries());

const withSubmit = async (key, button, fn) => {
  if (state.submitting.has(key)) return;
  state.submitting.add(key);
  const original = button?.textContent;
  if (button) {
    button.disabled = true;
    button.textContent = 'Working...';
  }
  try {
    await fn();
  } finally {
    state.submitting.delete(key);
    if (button) {
      button.disabled = false;
      button.textContent = original;
    }
  }
};

const saveSession = ({ user }) => {
  state.user = user;
};

const logout = async (message = '') => {
  await fetch('/api/auth/logout', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' }
  }).catch(() => {});
  state.user = null;
  $('#authScreen').classList.remove('hidden');
  $('#appShell').classList.add('hidden');
  if (message) toast(message);
};

const showApp = async () => {
  $('#authScreen').classList.add('hidden');
  $('#appShell').classList.remove('hidden');
  $('#profileName').textContent = state.user.name;
  $('#profileRole').textContent = state.user.role;
  $('#avatar').textContent = state.user.name.slice(0, 1).toUpperCase();
  $$('.admin-only').forEach((el) => el.classList.toggle('hidden', state.user.role !== 'Admin'));
  if ($('#dateLabel')) $('#dateLabel').textContent = new Intl.DateTimeFormat(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric'
  }).format(new Date());
  await refreshAll();
};

const refreshAll = async () => {
  try {
    const sort = $('#sortFilter')?.value || 'created_desc';
    const [projectsData, tasksData, usersData, dashboardData] = await Promise.all([
      api('/projects'),
      api(`/tasks?sort=${encodeURIComponent(sort)}`),
      api('/users'),
      api('/tasks/dashboard')
    ]);
    state.projects = projectsData.projects;
    state.projectMembers = await loadProjectMembers(projectsData.projects);
    state.tasks = tasksData.tasks;
    state.users = usersData.users;
    state.activity = dashboardData.activity;
    renderAssigneeOptions();
    renderSidebarProjects();
    renderDashboard(dashboardData);
    renderProjects();
    renderTasks();
    renderSettings();
    renderActivity();
  } catch (error) {
    toast(error.message);
    if (/token|auth/i.test(error.message)) logout();
  }
};

const renderSettings = () => {
  if (!$('#settingsView')) return;
  $('#settingsView').innerHTML = `
    <div class="dashboard-header">
      <div><h1>Settings</h1><p>Manage your profile, notifications, members, and workspace controls.</p></div>
    </div>
    <div class="settings-layout">
      <nav class="settings-nav">
        <button class="active" type="button">Profile</button>
        <button type="button">Account</button>
        <button type="button">Notifications</button>
        <button type="button">Members</button>
        <button type="button">Integrations</button>
      </nav>
      <section class="settings-card">
        <div class="panel-header"><h3>Profile</h3><button class="btn primary sm" type="button">Save changes</button></div>
        <div class="form-grid">
          <label class="field"><span>Full name</span><input value="${escapeHtml(state.user.name)}" /></label>
          <label class="field"><span>Email</span><input value="${escapeHtml(state.user.email)}" disabled /></label>
        </div>
        <div style="height:14px"></div>
        <div class="panel-header"><h3>Notification preferences</h3></div>
        <div class="task-list-table">
          ${['task_assigned', 'mentioned_in_comment', 'task_due_soon'].map((row) => `
            <div class="task-row" style="grid-template-columns:1fr 90px 90px">
              <span>${row.replaceAll('_', ' ')}</span><span class="chip">In-app on</span><span class="chip">Email on</span>
            </div>`).join('')}
        </div>
      </section>
    </div>
  `;
};

const iconAvatar = (name = 'U') => `<span class="avatar sm">${escapeHtml(name).slice(0, 1).toUpperCase()}</span>`;

const loadProjectMembers = async (projects) => {
  const entries = await Promise.all(
    projects.map(async (project) => {
      const data = await api(`/projects/${project.id}`);
      return [project.id, data.project.members || []];
    })
  );
  return Object.fromEntries(entries);
};

const renderDashboard = ({ summary, dueToday }) => {
  const cards = [
    ['Total tasks', summary.total_tasks || 0],
    ['Completed', summary.completed || 0],
    ['In progress', summary.in_progress || 0],
    ['Overdue', summary.overdue || 0]
  ];
  $('#summaryGrid').innerHTML = cards
    .map(([label, value]) => `<article class="summary-card"><span>${label}</span><strong>${value}</strong></article>`)
    .join('');

  $('#projectProgress').innerHTML = state.projects.length
    ? state.projects
        .map((project) => {
          const percent = project.task_count ? Math.round((project.completed_count / project.task_count) * 100) : 0;
          return `
            <div class="progress-item">
              <div class="progress-meta"><span>${escapeHtml(project.name)}</span><span>${percent}%</span></div>
              <div class="progress-track"><div class="progress-fill" style="width:${percent}%"></div></div>
            </div>
          `;
        })
        .join('')
    : '<div class="empty-state">No projects yet.</div>';

  $('#dueTodayList').innerHTML = dueToday.length
    ? dueToday.map(renderTaskMini).join('')
    : '<div class="empty-state">No unfinished tasks due today.</div>';

  renderActivity();
};

const renderProjects = () => {
  $('#projectGrid').innerHTML = state.projects.length
    ? state.projects
        .map((project) => {
          const percent = project.task_count ? Math.round((project.completed_count / project.task_count) * 100) : 0;
          const members = state.projectMembers[project.id] || [];
          return `
            <article class="project-card">
              <h3>${escapeHtml(project.name)}</h3>
              <p>${escapeHtml(project.description || 'No description')}</p>
              <div class="member-strip">
                ${members.length
                  ? members.map((member) => `<span class="member-pill">${escapeHtml(member.name)} · ${escapeHtml(member.project_role)}</span>`).join('')
                  : '<span class="member-pill">No members</span>'}
              </div>
              <div class="chip-row">
                <span class="chip">${project.member_count} members</span>
                <span class="chip">${project.task_count} tasks</span>
              </div>
              <div class="progress-track" aria-label="${percent}% complete">
                <div class="progress-fill" style="width:${percent}%"></div>
              </div>
              ${state.user.role === 'Admin' ? `
                <div class="card-actions">
                  <button class="tiny-btn" data-edit-project="${project.id}" type="button">Edit</button>
                  <button class="tiny-btn" data-invite-project="${project.id}" type="button">Invite</button>
                  <button class="tiny-btn danger" data-delete-project="${project.id}" type="button">Delete</button>
                </div>
              ` : ''}
            </article>
          `;
        })
        .join('')
    : '<div class="empty-state">Create a project to start tracking team delivery.</div>';
};

const renderSidebarProjects = () => {
  const el = $('#sidebarProjects');
  if (!el) return;
  el.innerHTML = state.projects.length
    ? state.projects.map((project, index) => `<div class="sidebar-project"><i class="dot" style="background:${['#3B82F6','#22C55E','#F59E0B','#EF4444'][index % 4]}"></i><span>${escapeHtml(project.name)}</span><b>${project.task_count || 0}</b></div>`).join('')
    : '<div class="sidebar-project"><i class="dot"></i><span>No projects</span></div>';
};

const filteredTasks = () => {
  const search = $('#searchInput').value.trim().toLowerCase();
  const status = $('#statusFilter').value;
  const priority = $('#priorityFilter').value;
  const assignedTo = $('#assigneeFilter').value;

  return state.tasks.filter((task) => {
    const matchesSearch = !search || `${task.title} ${task.description}`.toLowerCase().includes(search);
    return (
      matchesSearch &&
      (!status || task.status === status) &&
      (!priority || task.priority === priority) &&
      (!assignedTo || task.assigned_to === assignedTo)
    );
  });
};

const renderTasks = () => {
  const groups = { Todo: [], 'In Progress': [], Done: [] };
  filteredTasks().forEach((task) => groups[task.status].push(task));

  $('#taskBoard').className = 'task-board';
  $('#taskBoard').innerHTML = Object.entries(groups)
    .map(([status, rows]) => `
      <section class="task-column">
        <div class="column-title"><span>${status}</span><b>${rows.length}</b></div>
        ${rows.length ? rows.map(renderTaskCard).join('') : '<div class="empty-state">No tasks here.</div>'}
      </section>
    `)
    .join('');
};

const renderTaskRow = (task) => `
  <div class="task-row" data-open-task="${task.id}">
    <span><input type="checkbox" aria-label="Select task" /></span>
    <span class="status-${normalizeClass(task.status)}"><i class="status-dot"></i>${task.status}</span>
    <span class="priority-${task.priority}">${task.priority === 'High' ? '↑' : task.priority === 'Medium' ? '→' : '↓'}</span>
    <span class="task-title">${escapeHtml(task.title)}</span>
    <span>${iconAvatar(task.assignee_name || 'U')} ${escapeHtml(task.assignee_name || 'Unassigned')}</span>
    <span class="mono ${isOverdue(task) ? 'due-overdue' : ''}">${formatDate(task.due_date)}</span>
    <span>${escapeHtml(task.project_name || 'Project')}</span>
    <span>⋯</span>
  </div>
`;

const renderTaskMini = (task) => `
  <article class="task-card ${isOverdue(task) ? 'overdue' : ''}">
    <h4>${escapeHtml(task.title)}</h4>
    <div class="chip-row">
      <span class="chip priority-${task.priority}">${task.priority}</span>
      <span class="chip status-${normalizeClass(task.status)}">${task.status}</span>
    </div>
    <small>${escapeHtml(task.project_name || 'Project')} · ${escapeHtml(task.assignee_name || 'Unassigned')}</small>
  </article>
`;

const renderTaskCard = (task) => {
  const canChange = state.user.role === 'Admin' || task.assigned_to === state.user.id;
  return `
    <article class="task-card ${isOverdue(task) ? 'overdue' : ''}" data-open-task="${task.id}">
      <div>
        <h4>${escapeHtml(task.title)}</h4>
        <p>${escapeHtml(task.description || 'No description')}</p>
      </div>
      <div class="chip-row">
        <span class="chip priority-${task.priority}">${task.priority}</span>
        <span class="chip status-${normalizeClass(task.status)}">${task.status}</span>
        ${isOverdue(task) ? '<span class="chip priority-High">Overdue</span>' : ''}
      </div>
      <div class="task-meta">
        <span class="chip">${escapeHtml(task.project_name)}</span>
        <span class="chip">${escapeHtml(task.assignee_name || 'Unassigned')}</span>
        <span class="chip ${isOverdue(task) ? 'due-overdue' : ''}">${formatDate(task.due_date)}</span>
      </div>
      <div class="card-actions">
        ${canChange ? statusButtons(task) : ''}
        ${state.user.role === 'Admin' ? `
          <button class="tiny-btn" data-edit-task="${task.id}" type="button">Edit</button>
          <button class="tiny-btn danger" data-delete-task="${task.id}" type="button">Delete</button>
        ` : ''}
      </div>
    </article>
  `;
};

const statusButtons = (task) =>
  ['Todo', 'In Progress', 'Done']
    .filter((status) => status !== task.status)
    .map((status) => `<button class="tiny-btn" data-status-task="${task.id}" data-status="${status}" type="button">${status}</button>`)
    .join('');

const renderActivity = () => {
  const markup = state.activity.length
    ? state.activity
        .map((item) => `
          <article class="activity-item">
            <strong>${escapeHtml(item.actor_name || 'Someone')} ${escapeHtml(item.action)}</strong>
            <small>${formatDate(item.timestamp)}${item.project_name ? ` · ${escapeHtml(item.project_name)}` : ''}${!item.task_id && item.task_title ? ` · Deleted task: "${escapeHtml(item.task_title)}"` : ''}</small>
          </article>
        `)
        .join('')
    : '<div class="empty-state">No activity yet.</div>';

  $('#notificationCount').textContent = state.activity.length;
  $('#activityList').innerHTML = markup;
  $('#dashboardActivityList').innerHTML = markup;
};

const projectMemberOptions = (projectId, currentAssignee = '') => {
  const members = state.projectMembers[projectId] || [];
  const knownMemberIds = new Set(members.map((member) => member.id));
  const currentUser = currentAssignee && !knownMemberIds.has(currentAssignee)
    ? state.users.find((user) => user.id === currentAssignee)
    : null;
  const rows = currentUser ? members.concat({ ...currentUser, project_role: 'Not invited' }) : members;

  return ['<option value="">Unassigned</option>'].concat(
    rows.map((user) => `<option value="${user.id}">${escapeHtml(user.name)} (${escapeHtml(user.project_role || user.role)})</option>`)
  );
};

const renderAssigneeOptions = (projectId = null, currentAssignee = '') => {
  const selectedProjectId = projectId || $('select[name="projectId"]')?.value || state.projects[0]?.id;
  const options = projectMemberOptions(selectedProjectId, currentAssignee);
  const filterOptions = ['<option value="">All assignees</option>'].concat(
    state.users.map((user) => `<option value="${user.id}">${escapeHtml(user.name)}</option>`)
  );
  const projectSelect = $('select[name="projectId"]');
  const assigneeSelect = $('select[name="assignedTo"]');

  if (projectSelect) {
    projectSelect.innerHTML = state.projects
      .map((project) => `<option value="${project.id}">${escapeHtml(project.name)}</option>`)
      .join('');
    projectSelect.value = selectedProjectId || '';
  }
  if (assigneeSelect) {
    assigneeSelect.innerHTML = options.join('');
    assigneeSelect.value = currentAssignee || '';
  }
  if ($('#assigneeFilter')) $('#assigneeFilter').innerHTML = filterOptions.join('');
};

const bindFilterEvents = () => {
  ['statusFilter', 'priorityFilter', 'assigneeFilter'].forEach((id) => {
    const el = $(`#${id}`);
    if (el && !el.dataset.bound) {
      el.dataset.bound = 'true';
      el.addEventListener('input', renderTasks);
    }
  });
  const sort = $('#sortFilter');
  if (sort && !sort.dataset.bound) {
    sort.dataset.bound = 'true';
    sort.addEventListener('input', refreshAll);
  }
  const search = $('#searchInput');
  if (search && !search.dataset.bound) {
    search.dataset.bound = 'true';
    search.addEventListener('input', () => {
      clearTimeout(state.searchTimer);
      state.searchTimer = setTimeout(renderTasks, 300);
    });
  }
};

const openProjectDialog = (project = null) => {
  $('#projectDialogTitle').textContent = project ? 'Edit project' : 'New project';
  const form = $('#projectForm');
  form.id.value = project?.id || '';
  form.name.value = project?.name || '';
  form.description.value = project?.description || '';
  $('#projectDialog').showModal();
};

const openTaskDialog = (task = null) => {
  $('#taskDialogTitle').textContent = task ? 'Edit task' : 'New task';
  const form = $('#taskForm');
  form.id.value = task?.id || '';
  form.projectId.value = task?.project_id || state.projects[0]?.id || '';
  renderAssigneeOptions(form.projectId.value, task?.assigned_to || '');
  form.title.value = task?.title || '';
  form.description.value = task?.description || '';
  form.assignedTo.value = task?.assigned_to || '';
  form.status.value = task?.status || 'Todo';
  form.priority.value = task?.priority || 'Medium';
  form.dueDate.value = task ? dateInputValue(task.due_date) : dateInputValue(new Date());
  $('#taskDialog').showModal();
};

const openInviteDialog = (projectId) => {
  const form = $('#inviteForm');
  const existingIds = new Set((state.projectMembers[projectId] || []).map((member) => member.id));
  const candidates = state.users.filter((user) => !existingIds.has(user.id));
  form.projectId.value = projectId;
  form.role.value = 'Member';
  $('#inviteForm select[name="userId"]').innerHTML = candidates.length
    ? candidates.map((user) => `<option value="${user.id}">${escapeHtml(user.name)} (${escapeHtml(user.email)})</option>`).join('')
    : '<option value="">Everyone is already invited</option>';
  $('#inviteForm button[type="submit"]').disabled = candidates.length === 0;
  $('#inviteDialog').showModal();
};

const escapeHtml = (value) =>
  String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');

const initEvents = () => {
  const labels = { dashboard: 'Dashboard', projects: 'Projects', tasks: 'Tasks', settings: 'Settings' };
  $$('.nav-link, .mobile-tab').forEach((button) => {
    button.textContent = labels[button.dataset.view] || button.dataset.view;
  });

  $('#googleLoginBtn')?.addEventListener('click', (event) => {
    event.currentTarget.classList.remove('loading');
    toast('Google sign-in needs OAuth credentials enabled on the backend. Email login is ready.');
  });

  $$('[data-auth-tab]').forEach((button) => {
    button.addEventListener('click', () => {
      $$('[data-auth-tab]').forEach((tab) => tab.classList.remove('active'));
      button.classList.add('active');
      $('#loginForm').classList.toggle('hidden', button.dataset.authTab !== 'login');
      $('#signupForm').classList.toggle('hidden', button.dataset.authTab !== 'signup');
    });
  });

  $$('[data-route]').forEach((button) => {
    button.addEventListener('click', () => {
      history.pushState({}, '', button.dataset.route);
      renderAuthRoute();
    });
  });

  $('#signupForm input[name="password"]').addEventListener('input', (event) => {
    const value = event.target.value;
    const score = [value.length >= 8, /[A-Z]/.test(value), /\d/.test(value), /[^A-Za-z0-9]/.test(value)].filter(Boolean).length;
    const label = score >= 4 ? 'strong' : score >= 3 ? 'medium' : 'weak';
    $('#passwordStrength').textContent = `Password strength: ${label}`;
    $('#passwordStrength').className = `strength ${label}`;
  });

  $('#loginForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    await withSubmit('login', event.submitter, async () => {
      try {
        saveSession(await api('/auth/login', { method: 'POST', body: JSON.stringify(authPayload(event.currentTarget)) }));
        history.replaceState({}, '', '/');
        await showApp();
      } catch (error) {
        toast(error.message);
      }
    });
  });

  $('#signupForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    await withSubmit('signup', event.submitter, async () => {
      try {
        saveSession(await api('/auth/signup', { method: 'POST', body: JSON.stringify(authPayload(event.currentTarget)) }));
        history.replaceState({}, '', '/');
        await showApp();
      } catch (error) {
        toast(error.message);
      }
    });
  });

  $('#forgotForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    await withSubmit('forgot', event.submitter, async () => {
      try {
        const data = await api('/auth/forgot-password', { method: 'POST', body: JSON.stringify(authPayload(event.currentTarget)) });
        toast(data.message);
      } catch (error) {
        toast(error.message);
      }
    });
  });

  $('#resetForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    await withSubmit('reset', event.submitter, async () => {
      const payload = authPayload(event.currentTarget);
      if (payload.newPassword !== payload.confirmPassword) {
        toast('Passwords do not match');
        return;
      }
      try {
        const token = new URLSearchParams(location.search).get('token');
        const data = await api('/auth/reset-password', {
          method: 'POST',
          body: JSON.stringify({ token, newPassword: payload.newPassword })
        });
        toast(data.message);
        history.replaceState({}, '', '/');
        renderAuthRoute();
      } catch (error) {
        toast(error.message);
      }
    });
  });

  $('#logoutBtn').addEventListener('click', () => logout());
  $('#newProjectBtn').addEventListener('click', () => openProjectDialog());
  $('#newTaskBtn').addEventListener('click', () => openTaskDialog());
  $('#notificationBtn').addEventListener('click', () => $('#notificationPanel').classList.toggle('open'));
  $('#commandBtn')?.addEventListener('click', openCommandPalette);
  $('#mobileMenuBtn')?.addEventListener('click', () => toggleSidebar(true));

  $$('.nav-link, .mobile-tab').forEach((button) => {
    button.addEventListener('click', () => {
      state.view = button.dataset.view;
      $$('.nav-link, .mobile-tab').forEach((link) => link.classList.toggle('active', link.dataset.view === state.view));
      $$('.view').forEach((view) => view.classList.toggle('active', view.id === `${state.view}View`));
      $('#breadcrumb').innerHTML = `TaskFlow <span>/</span> ${labels[state.view]}`;
    });
  });

  bindFilterEvents();

  $('select[name="projectId"]')?.addEventListener('change', (event) => {
    renderAssigneeOptions(event.target.value, '');
  });

  $$('.view-switcher button').forEach((button) => {
    button.addEventListener('click', () => {
      $$('.view-switcher button').forEach((item) => item.classList.toggle('active', item === button));
      state.projectView = button.dataset.mode === 'kanban' ? 'kanban' : 'list';
      renderTasks();
    });
  });

  $$('[data-close-dialog]').forEach((button) => {
    button.addEventListener('click', () => button.closest('dialog').close());
  });

  $('#projectForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = authPayload(event.currentTarget);
    const isEdit = Boolean(data.id);
    await withSubmit('project', event.submitter, async () => {
      try {
        await api(isEdit ? `/projects/${data.id}` : '/projects', {
          method: isEdit ? 'PUT' : 'POST',
          body: JSON.stringify({ name: data.name, description: data.description })
        });
        $('#projectDialog').close();
        toast(isEdit ? 'Project updated.' : 'Project created.');
        await refreshAll();
      } catch (error) {
        toast(error.message);
      }
    });
  });

  $('#taskForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = authPayload(event.currentTarget);
    const isEdit = Boolean(data.id);
    await withSubmit('task', event.submitter, async () => {
      try {
        await api(isEdit ? `/tasks/${data.id}` : '/tasks', {
          method: isEdit ? 'PUT' : 'POST',
          body: JSON.stringify({
            projectId: data.projectId,
            title: data.title,
            description: data.description,
            assignedTo: data.assignedTo || null,
            status: data.status,
            priority: data.priority,
            dueDate: data.dueDate
          })
        });
        $('#taskDialog').close();
        toast(isEdit ? 'Task updated.' : 'Task created.');
        await refreshAll();
      } catch (error) {
        toast(error.message);
      }
    });
  });

  $('#inviteForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = authPayload(event.currentTarget);
    await withSubmit('invite', event.submitter, async () => {
      try {
        await api(`/projects/${data.projectId}/members`, {
          method: 'POST',
          body: JSON.stringify({ userId: data.userId, role: data.role })
        });
        $('#inviteDialog').close();
        toast('Member added to project.');
        await refreshAll();
      } catch (error) {
        toast(error.message);
      }
    });
  });

  document.addEventListener('click', async (event) => {
    const target = event.target;
    const projectId = target.dataset?.editProject;
    const deleteProjectId = target.dataset?.deleteProject;
    const inviteProjectId = target.dataset?.inviteProject;
    const taskId = target.dataset?.editTask;
    const deleteTaskId = target.dataset?.deleteTask;
    const statusTaskId = target.dataset?.statusTask;
    const openTaskId = target.closest('[data-open-task]')?.dataset.openTask;

    try {
      if (projectId) openProjectDialog(state.projects.find((project) => project.id === projectId));
      if (inviteProjectId) openInviteDialog(inviteProjectId);
      if (deleteProjectId && confirm('Delete this project and all of its tasks?')) {
        await api(`/projects/${deleteProjectId}`, { method: 'DELETE' });
        toast('Project deleted.');
        await refreshAll();
      }
      if (taskId) openTaskDialog(state.tasks.find((task) => task.id === taskId));
      if (deleteTaskId && confirm('Delete this task?')) {
        await api(`/tasks/${deleteTaskId}`, { method: 'DELETE' });
        toast('Task deleted.');
        await refreshAll();
      }
      if (statusTaskId) {
        await api(`/tasks/${statusTaskId}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ status: target.dataset.status })
        });
        toast('Task status updated.');
        await refreshAll();
      }
      if (openTaskId && !target.closest('button') && target.type !== 'checkbox') {
        openTaskDetail(state.tasks.find((task) => task.id === openTaskId));
      }
    } catch (error) {
      toast(error.message);
    }
  });
};

const openCommandPalette = () => {
  const palette = $('#commandPalette');
  palette.classList.remove('hidden');
  palette.innerHTML = `
    <div class="command-card">
      <input id="commandInput" placeholder="Search tasks, projects, or actions..." autocomplete="off" />
      <div id="commandResults" class="command-results"></div>
    </div>
  `;
  const input = $('#commandInput');
  const render = () => {
    const q = input.value.toLowerCase();
    const items = [
      { icon: '+', label: 'Create task', action: () => openTaskDialog() },
      { icon: '+', label: 'Create project', action: () => openProjectDialog() },
      ...state.projects.map((project) => ({ icon: '□', label: `Go to ${project.name}`, action: () => switchView('projects') })),
      ...state.tasks.map((task) => ({ icon: '☑', label: task.title, action: () => openTaskDetail(task) }))
    ].filter((item) => item.label.toLowerCase().includes(q)).slice(0, 9);
    $('#commandResults').innerHTML = items.map((item, index) => `<div class="command-item" data-command-index="${index}"><span>${item.icon}</span><span>${escapeHtml(item.label)}</span><kbd>↵</kbd></div>`).join('');
    $('#commandResults').onclick = (event) => {
      const row = event.target.closest('[data-command-index]');
      if (!row) return;
      palette.classList.add('hidden');
      items[Number(row.dataset.commandIndex)].action();
    };
  };
  input.addEventListener('input', render);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') palette.classList.add('hidden');
  });
  palette.addEventListener('click', (event) => {
    if (event.target === palette) palette.classList.add('hidden');
  }, { once: true });
  render();
  input.focus();
};

const switchView = (view) => {
  state.view = view;
  $$('.nav-link, .mobile-tab').forEach((link) => link.classList.toggle('active', link.dataset.view === view));
  $$('.view').forEach((panel) => panel.classList.toggle('active', panel.id === `${view}View`));
  $('#breadcrumb').innerHTML = `TaskFlow <span>/</span> ${view[0].toUpperCase()}${view.slice(1)}`;
};

const openTaskDetail = (task) => {
  if (!task) return;
  const panel = $('#taskDetailPanel');
  if (!panel) return;
  panel.classList.remove('hidden');
  panel.innerHTML = `
    <aside class="task-detail">
      <header class="detail-header">
        <div>
          <h2 class="detail-title">${escapeHtml(task.title)}</h2>
          <p class="mono">${escapeHtml(task.project_name || 'Project')} · Created ${formatDate(task.created_at)}</p>
        </div>
        <button class="icon-btn" id="closeTaskDetail" type="button" aria-label="Close">×</button>
      </header>
      <div class="chip-row">
        <span class="chip status-${normalizeClass(task.status)}"><i class="status-dot"></i>${task.status}</span>
        <span class="chip priority-${task.priority}">${task.priority}</span>
        <span class="chip">${escapeHtml(task.assignee_name || 'Unassigned')}</span>
        <span class="chip ${isOverdue(task) ? 'due-overdue' : ''}">${formatDate(task.due_date)}</span>
      </div>
      <section class="detail-section"><h4>Description</h4><p>${escapeHtml(task.description || 'Add a description...')}</p></section>
      <section class="detail-section"><h4>Checklist</h4><div class="empty-state"><strong>No checklist yet.</strong><span>Add checklist items from the v1 API.</span></div></section>
      <section class="detail-section"><h4>Attachments</h4><div class="empty-state"><strong>Drop files here.</strong><span>Attachments are stored through the backend metadata endpoint.</span></div></section>
      <section class="detail-section"><h4>Comments</h4><div class="empty-state"><strong>No comments yet.</strong><span>Mention teammates with @email.</span></div></section>
      <section class="detail-section"><h4>History</h4><div class="activity-list"><article class="activity-item">${iconAvatar(state.user.name)}<div><strong>Task viewed</strong><small>${new Date().toLocaleString()}</small></div></article></div></section>
    </aside>
  `;
  $('#closeTaskDetail').addEventListener('click', () => panel.classList.add('hidden'));
  panel.addEventListener('click', (event) => {
    if (event.target === panel) panel.classList.add('hidden');
  }, { once: true });
};

const boot = async () => {
  initEvents();
  document.addEventListener('keydown', (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      openCommandPalette();
    }
    if (event.key === 'Escape') {
      $('#commandPalette')?.classList.add('hidden');
      $('#taskDetailPanel')?.classList.add('hidden');
      $('#notificationPanel')?.classList.remove('open');
    }
  });
  try {
    const data = await api('/auth/me');
    state.user = data.user;
    await showApp();
  } catch (error) {
    renderAuthRoute();
  }
};

const renderAuthRoute = () => {
  const route = location.pathname;
  $('#authScreen').classList.remove('hidden');
  $('#appShell').classList.add('hidden');
  $('#loginForm').classList.toggle('hidden', route !== '/');
  $('#signupForm').classList.add('hidden');
  $('#forgotForm').classList.toggle('hidden', route !== '/forgot-password');
  $('#resetForm').classList.toggle('hidden', route !== '/reset-password');
  $$('[data-auth-tab]').forEach((tab) => tab.classList.toggle('active', tab.dataset.authTab === 'login'));
  if (route === '/verify-email' && !state.verifyingEmail) {
    state.verifyingEmail = true;
    api('/v1/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token: new URLSearchParams(location.search).get('token') || '' })
    })
      .then(() => {
        toast('Email verified. You can continue.');
        history.replaceState({}, '', '/');
        renderAuthRoute();
      })
      .catch((error) => toast(error.message))
      .finally(() => {
        state.verifyingEmail = false;
      });
  }
};

const toggleSidebar = (open) => {
  $('#sidebar')?.classList.toggle('open', open);
  $('#sidebarOverlay')?.classList.toggle('visible', open);
  $('#hamburgerBtn')?.setAttribute('aria-expanded', String(open));
  $('#mobileMenuBtn')?.setAttribute('aria-expanded', String(open));
};

boot();
