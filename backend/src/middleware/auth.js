const jwt = require('jsonwebtoken');
const prisma = require('../config/prisma');
const { effectivePermissions, hasPermission, isMainAdminRoles, isSubAdminRoles } = require('../services/permissions');

// Only the algorithm the server signs with is accepted (no "none", no algorithm switching).
const VERIFY_OPTIONS = { algorithms: ['HS256'] };

/**
 * The account behind a token, with the roles/permissions it holds *now*. Roles inside the token are never
 * trusted: a revoked role or permission, or a deleted account, loses access on its next request instead of
 * when the token expires. tokenVersion invalidates every earlier token after a password change/reset or a
 * sub-admin demotion (tokens minted before this field existed count as version 0).
 */
async function currentAccount(id) {
  const user = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      tokenVersion: true,
      mustChangePassword: true,
      userRoles: { where: { status: 'APPROVED' }, select: { role: { select: { name: true } } } },
      adminPermissions: { select: { permission: true } },
    },
  });
  if (!user) return null;
  const roles = (user.userRoles || []).map((ur) => ur.role.name);
  const granted = (user.adminPermissions || []).map((p) => p.permission);
  return {
    id: user.id,
    roles,
    permissions: effectivePermissions(roles, granted),
    isMainAdmin: isMainAdminRoles(roles),
    isSubAdmin: isSubAdminRoles(roles),
    tokenVersion: user.tokenVersion ?? 0,
    mustChangePassword: !!user.mustChangePassword,
  };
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
  if (!account || (payload.tv ?? 0) !== account.tokenVersion) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
  req.user = account;
  next();
};

exports.requireRole = (...allowed) => (req, res, next) => {
  if (!req.user) return res.status(401).json({ error: 'Missing or invalid Authorization header' });
  // Legacy 'ADMIN' means main admin only — a SUB_ADMIN must never pass an
  // old ADMIN gate; sub-admin access goes through requirePermission below.
  const roles = req.user.isMainAdmin ? [...req.user.roles, 'ADMIN', 'MAIN_ADMIN'] : req.user.roles;
  const ok = roles.some((r) => allowed.includes(r));
  if (!ok) {
    return res.status(403).json({ error: 'You do not have permission to do this' });
  }
  next();
};

/** Backend-enforced granular admin permission (main admin passes all). */
exports.requirePermission = (permission) => (req, res, next) => {
  if (!req.user) return res.status(401).json({ error: 'Missing or invalid Authorization header' });
  if (!hasPermission(req.user, permission)) {
    return res.status(403).json({ error: 'You do not have permission to do this', requiredPermission: permission });
  }
  next();
};

/** Main admin only (sub-admin management, audit log). Never grantable. */
exports.requireMainAdmin = (req, res, next) => {
  if (!req.user) return res.status(401).json({ error: 'Missing or invalid Authorization header' });
  if (!req.user.isMainAdmin) {
    return res.status(403).json({ error: 'Only the main admin can do this' });
  }
  next();
};

exports.VERIFY_OPTIONS = VERIFY_OPTIONS;
