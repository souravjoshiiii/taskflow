let Sentry = null;

if (process.env.SENTRY_DSN) {
  try {
    Sentry = require('@sentry/node');
    Sentry.init({
      dsn: process.env.SENTRY_DSN,
      environment: process.env.NODE_ENV || 'development',
      tracesSampleRate: Number(process.env.SENTRY_TRACES_SAMPLE_RATE || 0.1)
    });
  } catch (error) {
    console.warn('Sentry is configured but @sentry/node is not installed.');
  }
}

const logger = {
  info: (message, meta = {}) => console.log(JSON.stringify({ level: 'info', message, ...meta })),
  warn: (message, meta = {}) => console.warn(JSON.stringify({ level: 'warn', message, ...meta })),
  error: (error, meta = {}) => {
    const payload = {
      level: 'error',
      message: error.message || String(error),
      stack: error.stack,
      ...meta
    };
    console.error(JSON.stringify(payload));
    if (Sentry) Sentry.captureException(error, { extra: meta });
  }
};

module.exports = { logger, Sentry };
