const express = require('express');
const platform = require('../controllers/v1PlatformController');

const router = express.Router();

router.get('/overdue', platform.overdueReport);

module.exports = router;
