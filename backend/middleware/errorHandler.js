const notFound = (req, res, next) => {
  res.status(404);
  next(new Error(`Route not found: ${req.method} ${req.originalUrl}`));
};

const errorHandler = (err, req, res, next) => {
  const statusCode = res.statusCode && res.statusCode !== 200 ? res.statusCode : 500;
  const isProduction = process.env.NODE_ENV === 'production';
  logger.error(err, { path: req.originalUrl, method: req.method, status: statusCode, user_id: req.user?.id });

  res.status(statusCode).json({
    error: err.message || 'Unexpected server error',
    message: err.message || 'Unexpected server error',
    stack: isProduction ? undefined : err.stack
  });
};

module.exports = { notFound, errorHandler };
const { logger } = require('../utils/logger');
