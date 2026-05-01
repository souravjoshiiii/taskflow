const baseAuth = require('./authController');
const authFeatures = require('../services/authFeatureService');
const jwt = require('jsonwebtoken');
const users = require('../models/userModel');

const requestEmailVerification = async (req, res, next) => {
  try {
    const result = await authFeatures.createEmailVerification(req.user);
    res.json(result);
  } catch (error) {
    next(error);
  }
};

const verifyEmail = async (req, res, next) => {
  try {
    const user = await authFeatures.verifyEmail(req.body.token);
    if (!user) return res.status(400).json({ error: 'Verification link is invalid or expired' });
    res.json({ user });
  } catch (error) {
    next(error);
  }
};

const setupTwoFactor = async (req, res, next) => {
  try {
    res.json(await authFeatures.createTwoFactorSecret(req.user.id));
  } catch (error) {
    next(error);
  }
};

const verifyTwoFactor = async (req, res, next) => {
  try {
    const result = await authFeatures.verifyTwoFactor({ userId: req.user.id, code: req.body.code });
    if (!result) return res.status(400).json({ error: 'Invalid two-factor code' });
    res.json({ message: 'Two-factor authentication enabled.', backupCodes: result.backupCodes });
  } catch (error) {
    next(error);
  }
};

const confirmTwoFactor = async (req, res, next) => {
  try {
    const payload = jwt.verify(req.body.tempToken, process.env.JWT_SECRET);
    if (payload.purpose !== 'totp-login') return res.status(401).json({ error: 'Invalid two-factor session' });
    const valid = await authFeatures.confirmTwoFactorLogin({ userId: payload.id, code: req.body.code });
    if (!valid) return res.status(401).json({ error: 'Invalid two-factor code' });
    const user = await users.findById(payload.id);
    await baseAuth.issueSession({ req, res, user });
    res.json({ user });
  } catch (error) {
    res.status(401).json({ error: 'Invalid or expired two-factor session' });
  }
};

const googleOAuth = async (req, res, next) => {
  try {
    const user = await authFeatures.googleOAuth({ idToken: req.body.idToken });
    await baseAuth.issueSession({ req, res, user });
    res.json({ user });
  } catch (error) {
    res.status(400).json({ error: 'Unable to authenticate with Google' });
  }
};

const githubOAuth = async (req, res) => {
  try {
    const user = await authFeatures.githubOAuth({ profile: req.body.profile });
    await baseAuth.issueSession({ req, res, user });
    res.json({ user });
  } catch (error) {
    res.status(400).json({ error: 'Unable to authenticate with GitHub' });
  }
};

module.exports = {
  ...baseAuth,
  confirmTwoFactor,
  githubOAuth,
  googleOAuth,
  requestEmailVerification,
  setupTwoFactor,
  verifyEmail,
  verifyTwoFactor
};
