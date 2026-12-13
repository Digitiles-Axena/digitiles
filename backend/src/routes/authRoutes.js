const express = require('express');
const { register, login, me } = require('../controllers/authController');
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

module.exports = router;
