const prisma = require('../config/prisma');

// Append-only admin audit log. Best-effort for request-path logging (a log
// failure must not break the action), but grant/revoke code writes through
// the same helper inside its transaction so those records are atomic.
// Never put passwords, tokens or hashes in metadata.
async function logAdminAction({ actorId, action, targetType = null, targetId = null, metadata = null, ip = null }, client = prisma) {
  try {
    if (!client.adminAuditLog) return;
    await client.adminAuditLog.create({
      data: {
        actorId: actorId ?? null,
        action,
        targetType,
        targetId: targetId === null || targetId === undefined ? null : String(targetId),
        metadata: metadata ?? undefined,
        ip: ip ? String(ip).slice(0, 64) : null,
      },
    });
  } catch (err) {
    console.error('Admin audit log failed:', err.message);
  }
}

/** Audit successful mutations on an admin router (method + path + status). */
const auditMutations = (prefix) => (req, res, next) => {
  if (req.method === 'GET') return next();
  res.on('finish', () => {
    if (res.statusCode < 400 && req.user) {
      logAdminAction({
        actorId: req.user.id,
        action: `${prefix}.${req.method.toLowerCase()}`,
        targetType: 'route',
        targetId: req.originalUrl.split('?')[0],
        metadata: { status: res.statusCode },
        ip: req.ip,
      });
    }
  });
  next();
};

module.exports = { logAdminAction, auditMutations };
