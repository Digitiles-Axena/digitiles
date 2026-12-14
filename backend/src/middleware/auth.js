const jwt = require('jsonwebtoken');
const prisma = require('../config/prisma');

// Only the algorithm the server signs with is accepted (no "none", no algorithm switching).
const VERIFY_OPTIONS = { algorithms: ['HS256'] };

/**
 * The account behind a token, with the roles it holds *now*. The roles inside the token are never trusted: a role
 * that was revoked, or an account that was deleted, loses access on its next request instead of when the token
 * expires.
 */
async function currentAccount(id) {
  const user = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      userRoles: { where: { status: 'APPROVED' }, select: { role: { select: { name: true } } } },
    },
  });
  if (!user) return null;
  return { id: user.id, roles: user.userRoles.map((ur) => ur.role.name) };
}

exports.authenticate = async (req, res, next) => {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'Missing or invalid Authorization header' });
  }

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET, VERIFY_OPTIONS);
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }

  const id = Number(payload.sub);
  if (!Number.isSafeInteger(id) || id <= 0) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
  let account;
  try {
    account = await currentAccount(id);
  } catch (err) {
    return next(err);
  }
  if (!account) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
  req.user = account;
  next();
};

exports.requireRole = (...allowed) => (req, res, next) => {
  if (!req.user) return res.status(401).json({ error: 'Missing or invalid Authorization header' });
  const ok = req.user.roles.some((r) => allowed.includes(r));
  if (!ok) {
    return res.status(403).json({ error: 'You do not have permission to do this' });
  }
  next();
};

exports.VERIFY_OPTIONS = VERIFY_OPTIONS;
