const express = require('express');
const requireRole = require('../middleware/requireRole');
const { processDue } = require('../services/notificationService');
const platform = require('../controllers/v1PlatformController');
const { validateBody } = require('../middleware/joiValidate');
const schemas = require('../validation/v1Schemas');

const router = express.Router();

router.get('/', platform.notifications);
router.patch('/read-all', platform.readAllNotifications);
router.patch('/:id/read', platform.readNotification);
router.get('/preferences', platform.preferences);
router.put('/preferences', validateBody(schemas.notificationPreference), platform.upsertPreference);
router.post('/process', requireRole('Admin'), async (req, res, next) => {
  try {
    const jobs = await processDue({ limit: Number(req.body.limit || 20) });
    res.json({ jobs });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
