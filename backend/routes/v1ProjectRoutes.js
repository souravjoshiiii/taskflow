const express = require('express');
const baseProjectRoutes = require('./projectRoutes');
const controller = require('../controllers/v1ProjectController');
const requireRole = require('../middleware/requireRole');
const { validateBody } = require('../middleware/joiValidate');
const schemas = require('../validation/v1Schemas');

const router = express.Router();

router.get('/views', controller.projectViews);
router.post('/:id/archive', requireRole('Admin'), controller.archiveProject);
router.post('/:id/restore', requireRole('Admin'), controller.restoreProject);
router.post('/:id/duplicate', requireRole('Admin'), controller.duplicateProject);
router.get('/:id/milestones', controller.listMilestones);
router.post('/:id/milestones', validateBody(schemas.milestone), controller.createMilestone);
router.get('/:id/stats', controller.projectStats);
router.get('/:id/workload', controller.workload);
router.use('/', baseProjectRoutes);

module.exports = router;
