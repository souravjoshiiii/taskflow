const express = require('express');
const { body, param } = require('express-validator');
const {
  createProject,
  deleteProject,
  getProject,
  inviteMember,
  listProjects,
  removeMember,
  updateProject
} = require('../controllers/projectController');
const { authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');

const router = express.Router();

router.get('/', listProjects);
router.get('/:id', [param('id').isUUID().withMessage('Project id must be a UUID')], validate, getProject);

router.post(
  '/',
  authorize('Admin'),
  [
    body('name').trim().isLength({ min: 2, max: 160 }).withMessage('Project name must be 2-160 characters'),
    body('description').optional({ values: 'falsy' }).trim().isLength({ max: 2000 }).withMessage('Description is too long')
  ],
  validate,
  createProject
);

router.put(
  '/:id',
  authorize('Admin'),
  [
    param('id').isUUID().withMessage('Project id must be a UUID'),
    body('name').trim().isLength({ min: 2, max: 160 }).withMessage('Project name must be 2-160 characters'),
    body('description').optional({ values: 'falsy' }).trim().isLength({ max: 2000 }).withMessage('Description is too long')
  ],
  validate,
  updateProject
);

router.delete(
  '/:id',
  authorize('Admin'),
  [param('id').isUUID().withMessage('Project id must be a UUID')],
  validate,
  deleteProject
);

router.post(
  '/:id/members',
  authorize('Admin'),
  [
    param('id').isUUID().withMessage('Project id must be a UUID'),
    body('userId').isUUID().withMessage('User id must be a UUID'),
    body('role').optional().isIn(['Admin', 'Member']).withMessage('Role must be Admin or Member')
  ],
  validate,
  inviteMember
);

router.delete(
  '/:id/members/:userId',
  authorize('Admin'),
  [
    param('id').isUUID().withMessage('Project id must be a UUID'),
    param('userId').isUUID().withMessage('User id must be a UUID')
  ],
  validate,
  removeMember
);

module.exports = router;
