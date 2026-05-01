const express = require('express');
const platform = require('../controllers/v1PlatformController');

const router = express.Router();

router.get('/', platform.search);

module.exports = router;
