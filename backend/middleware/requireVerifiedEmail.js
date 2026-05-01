const requireVerifiedEmail = (req, res, next) => {
  if (!req.user?.email_verified_at) {
    return res.status(403).json({
      error: 'Please verify your email before continuing.',
      code: 'EMAIL_NOT_VERIFIED'
    });
  }
  next();
};

module.exports = requireVerifiedEmail;
