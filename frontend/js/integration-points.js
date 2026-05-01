/*
 * TaskFlow frontend integration points for the new /api/v1 platform APIs.
 * The current UI is vanilla JS; these helpers are intentionally framework-neutral
 * so they can be called from React, Vue, or this app's existing app.js.
 */

export const v1 = {
  verifyEmail: (token) =>
    fetch('/api/v1/auth/verify-email', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token })
    }),

  setup2fa: () =>
    fetch('/api/v1/auth/2fa/setup', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' }
    }),

  confirm2fa: ({ tempToken, code }) =>
    fetch('/api/v1/auth/2fa/confirm', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tempToken, code })
    }),

  sessions: () => fetch('/api/v1/auth/sessions', { credentials: 'include' }),

  addComment: ({ taskId, body, parentCommentId = null }) =>
    fetch('/api/v1/tasks/comments', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ taskId, body, parentCommentId })
    }),

  addAttachment: ({ taskId, fileName, mimeType, sizeBytes, storageKey, publicUrl }) =>
    fetch('/api/v1/tasks/attachments', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ taskId, fileName, mimeType, sizeBytes, storageKey, publicUrl })
    }),

  archiveProject: (projectId) =>
    fetch(`/api/v1/projects/${projectId}/archive`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' }
    }),

  duplicateProject: (projectId) =>
    fetch(`/api/v1/projects/${projectId}/duplicate`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' }
    }),

  createMilestone: ({ projectId, title, dueDate }) =>
    fetch(`/api/v1/projects/${projectId}/milestones`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, dueDate })
    }),

  addChecklistItem: ({ taskId, title }) =>
    fetch(`/api/v1/tasks/${taskId}/checklist`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title })
    }),

  addDependency: ({ taskId, toTaskId, type = 'blocks' }) =>
    fetch(`/api/v1/tasks/${taskId}/dependencies`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ toTaskId, type })
    }),

  startTimer: (taskId) =>
    fetch(`/api/v1/tasks/${taskId}/time/start`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' }
    }),

  globalSearch: (q) => fetch(`/api/v1/search?q=${encodeURIComponent(q)}`, { credentials: 'include' }),

  bulkTasks: ({ taskIds, action, value }) =>
    fetch('/api/v1/tasks/bulk', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ taskIds, action, value })
    }),

  markActivityRead: (activityId) =>
    fetch(`/api/v1/activity/${activityId}/read`, {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' }
    }),

  notifications: () => fetch('/api/v1/notifications', { credentials: 'include' }),
  overdueReport: () => fetch('/api/v1/reports/overdue', { credentials: 'include' })
};
