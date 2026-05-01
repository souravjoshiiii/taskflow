const express = require('express');
const { body } = require('express-validator');
const rateLimit = require('express-rate-limit');
const { forgotPassword, login, logout, me, resetPassword, signup } = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');
const validate = require('../middleware/validate');

const router = express.Router();
const passwordPattern = /^(?=.*[A-Z])(?=.*\d).{8,}$/;
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: { error: 'Too many login attempts. Please try again in 15 minutes.' },
  standardHeaders: true,
  legacyHeaders: false
});
const signupLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  message: { error: 'Too many signup attempts.' },
  standardHeaders: true,
  legacyHeaders: false
});

router.post(
  '/signup',
  signupLimiter,
  [
    body('name').trim().isLength({ min: 2, max: 120 }).withMessage('Name must be 2-120 characters'),
    body('email').isEmail().withMessage('Valid email is required').normalizeEmail(),
    body('password')
      .matches(passwordPattern)
      .withMessage('Password must be at least 8 characters and include one uppercase letter and one number'),
    body('role').optional().isIn(['Admin', 'Member']).withMessage('Role must be Admin or Member')
  ],
  validate,
  signup
);

router.post(
  '/login',
  loginLimiter,
  [
    body('email').isEmail().withMessage('Invalid email or password').normalizeEmail(),
    body('password').notEmpty().withMessage('Invalid email or password')
  ],
  validate,
  login
);

router.post(
  '/forgot-password',
  [body('email').isEmail().withMessage('Valid email is required').normalizeEmail()],
  validate,
  forgotPassword
);

router.post(
  '/reset-password',
  [
    body('token').isLength({ min: 32 }).withMessage('Reset token is required'),
    body('newPassword')
      .matches(passwordPattern)
      .withMessage('Password must be at least 8 characters and include one uppercase letter and one number')
  ],
  validate,
  resetPassword
);

router.get('/me', authenticate, me);
router.post('/logout', authenticate, logout);

module.exports = router;
