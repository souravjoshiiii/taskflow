const csrfOrigin = (req, res, next) => {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return next();

  const allowedOrigin = process.env.FRONTEND_URL || process.env.CORS_ORIGIN || `${req.protocol}://${req.get('host')}`;
  const origin = req.headers.origin || req.headers.referer;

  if (origin && !origin.startsWith(allowedOrigin)) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  return next();
};

module.exports = csrfOrigin;
