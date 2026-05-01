const apiVersion = (req, res, next) => {
  if (req.path.startsWith('/api/v1')) {
    res.setHeader('X-API-Version', '1');
  }
  next();
};

const goneForLegacyApi = (req, res) => {
  res.status(410).json({
    error: 'This API version has been retired. Please use /api/v1.',
    migrationGuide: '/README.md#api-reference'
  });
};

module.exports = { apiVersion, goneForLegacyApi };
