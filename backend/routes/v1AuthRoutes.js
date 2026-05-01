const express = require('express');
const rateLimit = require('express-rate-limit');
const { body } = require('express-validator');
const auth = require('../controllers/v1AuthController');
const platform = require('../controllers/v1PlatformController');
const { authenticate } = require('../middleware/auth');
const { validateBody } = require('../middleware/joiValidate');
const schemas = require('../validation/v1Schemas');
const validate = require('../middleware/validate');

const router = express.Router();
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10, standardHeaders: true, legacyHeaders: false });
const passwordPattern = /^(?=.*[A-Z])(?=.*\d).{8,}$/;

router.post(
  '/signup',
  authLimiter,
  [
    body('name').trim().isLength({ min: 2, max: 120 }).withMessage('Name must be 2-120 characters'),
    body('email').isEmail().withMessage('Valid email is required').normalizeEmail(),
    body('password').matches(passwordPattern).withMessage('Password must be at least 8 characters and include one uppercase letter and one number'),
    body('role').optional().isIn(['Admin', 'Member']).withMessage('Role must be Admin or Member')
  ],
  validate,
  auth.signup
);
router.post(
  '/login',
  authLimiter,
  [
    body('email').isEmail().withMessage('Invalid email or password').normalizeEmail(),
    body('password').notEmpty().withMessage('Invalid email or password')
  ],
  validate,
  auth.login
);
router.post('/forgot-password', [body('email').isEmail().withMessage('Valid email is required').normalizeEmail()], validate, auth.forgotPassword);
router.post(
  '/reset-password',
  [
    body('token').isLength({ min: 32 }).withMessage('Reset token is required'),
    body('newPassword').matches(passwordPattern).withMessage('Password must be at least 8 characters and include one uppercase letter and one number')
  ],
  validate,
  auth.resetPassword
);
router.post('/oauth/google', validateBody(schemas.oauthGoogle), auth.googleOAuth);
router.post('/oauth/github', validateBody(schemas.oauthGithub), auth.githubOAuth);
router.post('/verify-email', validateBody(schemas.emailVerification), auth.verifyEmail);
router.get('/me', authenticate, auth.me);
router.post('/logout', authenticate, auth.logout);
router.get('/sessions', authenticate, platform.listSessions);
router.delete('/sessions', authenticate, platform.revokeOtherSessions);
router.delete('/sessions/:id', authenticate, platform.revokeSession);
router.post('/email-verification', authenticate, auth.requestEmailVerification);
router.post('/2fa/setup', authenticate, auth.setupTwoFactor);
router.post(
  '/2fa/verify',
  authenticate,
  [body('code').isLength({ min: 6, max: 8 }).withMessage('Two-factor code is required')],
  validate,
  auth.verifyTwoFactor
);
router.post(
  '/2fa/confirm',
  [body('tempToken').isLength({ min: 20 }).withMessage('Two-factor session is required'), body('code').isLength({ min: 6, max: 8 }).withMessage('Two-factor code is required')],
  validate,
  auth.confirmTwoFactor
);

module.exports = router;
