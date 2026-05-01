const express = require('express');
const controller = require('../controllers/v1ActivityController');
const pagination = require('../middleware/pagination');

const router = express.Router();

router.get('/', pagination(), controller.listActivity);
router.put('/read-all', controller.markAllRead);
router.put('/:id/read', controller.markRead);

module.exports = router;
