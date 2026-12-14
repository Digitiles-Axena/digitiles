const express = require('express');
const { register, login, me, changePassword, forgotPassword, resetPassword } = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');
const { limit, perIpLimit } = require('../middleware/rateLimit');

const router = express.Router();

const MINUTE = 60_000;
const TOO_MANY = 'Too many attempts. Please wait a few minutes and try again.';

// Password guessing: a limit per address, and one per account so spreading attempts over many addresses does not help.
const loginPerIp = perIpLimit({ max: 20, windowMs: 15 * MINUTE, message: TOO_MANY });
const loginPerAccount = limit({
  keyOf: (req) => `login:${String(req.body?.email ?? '').trim().toLowerCase().slice(0, 254)}`,
  max: 10,
  windowMs: 15 * MINUTE,
  message: TOO_MANY,
});
const registerPerIp = perIpLimit({ max: 10, windowMs: 60 * MINUTE, message: TOO_MANY });

router.post('/register', registerPerIp, register);
router.post('/login', loginPerIp, loginPerAccount, login);
router.get('/me', authenticate, me);

// Password rotation: authenticated + current-password verify, rate limited.
const changePerUser = limit({ keyOf: (req) => `change-pw:${req.user.id}`, max: 5, windowMs: 15 * MINUTE, message: TOO_MANY });
router.post('/change-password', authenticate, changePerUser, changePassword);

// Reset flow: strict per-IP + per-account limits, generic responses.
const forgotPerIp = perIpLimit({ max: 5, windowMs: 60 * MINUTE, message: TOO_MANY });
const forgotPerAccount = limit({
  keyOf: (req) => `forgot:${String(req.body?.email ?? '').trim().toLowerCase().slice(0, 254)}`,
  max: 3, windowMs: 60 * MINUTE, message: TOO_MANY,
});
const resetPerIp = perIpLimit({ max: 10, windowMs: 60 * MINUTE, message: TOO_MANY });
router.post('/forgot-password', forgotPerIp, forgotPerAccount, forgotPassword);
router.post('/reset-password', resetPerIp, resetPassword);

module.exports = router;
