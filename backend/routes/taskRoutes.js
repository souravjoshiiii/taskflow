const express = require('express');
const { body, param, query } = require('express-validator');
const {
  createTask,
  dashboard,
  deleteTask,
  listTasks,
  updateTask,
  updateTaskStatus
} = require('../controllers/taskController');
const validate = require('../middleware/validate');

const router = express.Router();

const statusValidator = body('status').isIn(['Todo', 'In Progress', 'Done']).withMessage('Invalid status');
const priorityValidator = body('priority').isIn(['Low', 'Medium', 'High']).withMessage('Invalid priority');

router.get(
  '/',
  [
    query('projectId').optional({ values: 'falsy' }).isUUID().withMessage('Project id must be a UUID'),
    query('assignedTo').optional({ values: 'falsy' }).isUUID().withMessage('Assigned user must be a UUID'),
    query('status').optional({ values: 'falsy' }).isIn(['Todo', 'In Progress', 'Done']).withMessage('Invalid status'),
    query('priority').optional({ values: 'falsy' }).isIn(['Low', 'Medium', 'High']).withMessage('Invalid priority'),
    query('search').optional({ values: 'falsy' }).trim().isLength({ max: 120 }).withMessage('Search is too long'),
    query('sort').optional({ values: 'falsy' }).isIn(['due_date_asc', 'due_date_desc', 'priority_high', 'created_desc']).withMessage('Invalid sort')
  ],
  validate,
  listTasks
);

router.get('/dashboard', dashboard);

router.post(
  '/',
  [
    body('projectId').isUUID().withMessage('Project id must be a UUID'),
    body('parentTaskId').optional({ nullable: true, values: 'falsy' }).isUUID().withMessage('Parent task must be a UUID'),
    body('title').trim().isLength({ min: 2, max: 180 }).withMessage('Task title must be 2-180 characters'),
    body('description').optional({ values: 'falsy' }).trim().isLength({ max: 3000 }).withMessage('Description is too long'),
    body('assignedTo').optional({ nullable: true, values: 'falsy' }).isUUID().withMessage('Assigned user must be a UUID'),
    body('status').optional().isIn(['Todo', 'In Progress', 'Done']).withMessage('Invalid status'),
    body('priority').optional().isIn(['Low', 'Medium', 'High']).withMessage('Invalid priority'),
    body('dueDate').isISO8601({ strict: true }).toDate().withMessage('Due date must be a valid date')
  ],
  validate,
  createTask
);

router.put(
  '/:id',
  [
    param('id').isUUID().withMessage('Task id must be a UUID'),
    body('title').trim().isLength({ min: 2, max: 180 }).withMessage('Task title must be 2-180 characters'),
    body('description').optional({ values: 'falsy' }).trim().isLength({ max: 3000 }).withMessage('Description is too long'),
    body('assignedTo').optional({ nullable: true, values: 'falsy' }).isUUID().withMessage('Assigned user must be a UUID'),
    statusValidator,
    priorityValidator,
    body('dueDate').isISO8601({ strict: true }).toDate().withMessage('Due date must be a valid date')
  ],
  validate,
  updateTask
);

router.patch(
  '/:id/status',
  [
    param('id').isUUID().withMessage('Task id must be a UUID'),
    statusValidator
  ],
  validate,
  updateTaskStatus
);

router.delete(
  '/:id',
  [param('id').isUUID().withMessage('Task id must be a UUID')],
  validate,
  deleteTask
);

module.exports = router;
