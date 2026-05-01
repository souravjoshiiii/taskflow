const express = require('express');
const baseTaskRoutes = require('./taskRoutes');
const featureController = require('../controllers/v1TaskFeatureController');
const platform = require('../controllers/v1PlatformController');
const requireRole = require('../middleware/requireRole');
const pagination = require('../middleware/pagination');
const { validateBody } = require('../middleware/joiValidate');
const schemas = require('../validation/v1Schemas');

const router = express.Router();

router.post('/bulk', validateBody(schemas.bulkTasks), platform.bulkTasks);

router.get('/:id/checklist', platform.listChecklist);
router.post('/:id/checklist', validateBody(schemas.checklist), platform.createChecklist);
router.patch('/:id/checklist/reorder', validateBody(schemas.checklistReorder), platform.reorderChecklist);
router.patch('/:id/checklist/:itemId', validateBody(schemas.checklistUpdate), platform.updateChecklist);
router.delete('/:id/checklist/:itemId', platform.deleteChecklist);

router.get('/:id/dependencies', platform.listDependencies);
router.post('/:id/dependencies', validateBody(schemas.dependency), platform.addDependency);

router.post('/:id/time/start', platform.startTime);
router.post('/:id/time/stop', validateBody(schemas.timeStop), platform.stopTime);
router.post('/:id/time/log', validateBody(schemas.timeManual), platform.manualTime);
router.get('/:id/time', platform.listTime);

router.get('/:taskId/comments', pagination(), featureController.listComments);
router.post('/comments', validateBody(schemas.comment), featureController.createComment);
router.post('/attachments', validateBody(schemas.attachment), featureController.createAttachment);
router.post('/labels', requireRole('Admin'), validateBody(schemas.label), featureController.upsertLabel);
router.get('/:taskId/history', pagination(), featureController.taskHistory);
router.use('/', baseTaskRoutes);

module.exports = router;
