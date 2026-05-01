const express = require('express');
const platform = require('../controllers/v1PlatformController');

const router = express.Router();

router.post('/export', platform.accountExport);
router.delete('/', platform.deleteAccount);

module.exports = router;
