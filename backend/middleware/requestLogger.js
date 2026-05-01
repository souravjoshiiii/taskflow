const { logger } = require('../utils/logger');

const requestLogger = (req, res, next) => {
  const started = Date.now();
  res.on('finish', () => {
    logger.info('http_request', {
      method: req.method,
      path: req.originalUrl,
      status: res.statusCode,
      duration_ms: Date.now() - started,
      user_id: req.user?.id
    });
  });
  next();
};

module.exports = requestLogger;
