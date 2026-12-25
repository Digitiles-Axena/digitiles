const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const prisma = require('../config/prisma');
const { demoLoginBlocked, validateNewPassword } = require('../services/passwordPolicy');
const { effectivePermissions, isMainAdminRoles, isSubAdminRoles } = require('../services/permissions');
const { logAdminAction } = require('../services/audit');
const { isTeamEmail } = require('../services/teamAllowlist');

// Roles in the token are only a hint for the frontend: the API reloads them from the database on every request.
function signToken(user, roles) {
  return jwt.sign(
    { sub: user.id, roles, tv: user.tokenVersion ?? 0 },
    process.env.JWT_SECRET,
    { algorithm: 'HS256', expiresIn: '1d' }
  );
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 8;
// bcrypt only uses the first 72 bytes: longer passwords would be silently cut.
const MAX_PASSWORD_BYTES = 72;
const isText = (v) => typeof v === 'string';

// Compared against when the email is unknown, so a wrong email takes as long as a wrong password and response times
// don't reveal which accounts exist.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password-placeholder', 10);

async function getApprovedRoles(userId) {
  const userRoles = await prisma.userRole.findMany({
    where: { userId, status: 'APPROVED' },
    include: { role: true },
  });
  return userRoles.map((ur) => ur.role.name);
}

exports.register = async (req, res) => {
  const { username, email, password } = req.body || {};

  if (!isText(username) || !isText(email) || !isText(password) || !username.trim() || !email.trim() || !password) {
    return res.status(400).json({ error: 'username, email and password are required' });
  }
  if (username.trim().length > 60) {
    return res.status(400).json({ error: 'Username must be at most 60 characters' });
  }
  if (email.length > 254 || !EMAIL_RE.test(email.trim())) {
    return res.status(400).json({ error: 'Please enter a valid email address' });
  }
  if (password.length < MIN_PASSWORD) {
    return res.status(400).json({ error: 'Password must be at least 8 characters' });
  }
  // Team allowlist: only allowlisted team emails may register; everyone else is blocked.
  if (!isTeamEmail(email)) {
    return res.status(403).json({ error: 'Registration is currently limited to the DigiTiles team.' });
  }
  if (Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES) {
    return res.status(400).json({ error: 'Password must be at most 72 bytes' });
  }

  const customerRole = await prisma.role.findUnique({ where: { name: 'CUSTOMER' } });
  if (!customerRole) {
    return res.status(500).json({ error: 'Roles are not seeded. Run: npx prisma db seed' });
  }

  const passwordHash = await bcrypt.hash(password, 10);

  try {
    const user = await prisma.user.create({
      data: {
        username: username.trim(),
        email: email.trim().toLowerCase(),
        passwordHash,
        userRoles: {
          create: { roleId: customerRole.id, status: 'APPROVED', isDefault: true },
        },
      },
    });

    const roles = ['CUSTOMER'];
    return res.status(201).json({
      token: signToken(user, roles),
      user: { id: user.id, username: user.username, email: user.email, roles },
    });
  } catch (err) {
    if (err.code === 'P2002') {
      return res.status(409).json({ error: 'Username or email already in use' });
    }
    throw err;
  }
};

exports.login = async (req, res) => {
  const { email, password } = req.body || {};

  if (!isText(email) || !isText(password) || !email || !password) {
    return res.status(400).json({ error: 'email and password are required' });
  }
  if (email.length > 254 || password.length > 1024) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }

  const user = await prisma.user.findUnique({
    where: { email: email.trim().toLowerCase() },
  });

  // Production: a known demo/placeholder password never signs in, even on an
  // old seeded account. Generic error, same as a wrong password.
  if (demoLoginBlocked(password)) {
    await bcrypt.compare(password, DUMMY_HASH);
    return res.status(401).json({ error: 'Invalid email or password' });
  }

  // Always run one bcrypt comparison, whether or not the account exists.
  const valid = await bcrypt.compare(password, user ? user.passwordHash : DUMMY_HASH);
  if (!user || !valid) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }

  const roles = await getApprovedRoles(user.id);
  return res.json({
    token: signToken(user, roles),
    user: { id: user.id, username: user.username, email: user.email, roles },
  });
};

exports.me = async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.user.id } });
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }
  const roles = await getApprovedRoles(user.id);
  const granted = prisma.adminPermission
    ? (await prisma.adminPermission.findMany({ where: { userId: user.id }, select: { permission: true } })).map((g) => g.permission)
    : [];
  return res.json({
    id: user.id, username: user.username, email: user.email, roles,
    isMainAdmin: isMainAdminRoles(roles),
    isSubAdmin: isSubAdminRoles(roles),
    permissions: effectivePermissions(roles, granted),
    mustChangePassword: !!user.mustChangePassword,
  });
};
// ---- Secure password change / rotation ----
// The new password is only ever sent to this API over TLS by the account
// holder, verified against the current password, bcrypt-hashed, and every
// earlier token is invalidated (tokenVersion bump). Never accept or store a
// password from chat, email or a ticket.

exports.changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (!isText(currentPassword) || !isText(newPassword) || !currentPassword) {
      return res.status(400).json({ error: 'currentPassword and newPassword are required' });
    }
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user) return res.status(404).json({ error: 'User not found' });
    const valid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!valid) return res.status(401).json({ error: 'Current password is incorrect' });
    if (newPassword === currentPassword) {
      return res.status(400).json({ error: 'New password must be different from the current password' });
    }
    const policyError = validateNewPassword(newPassword, { admin: req.user.isMainAdmin || req.user.isSubAdmin });
    if (policyError) return res.status(400).json({ error: policyError });

    const passwordHash = await bcrypt.hash(newPassword, 12);
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        tokenVersion: { increment: 1 },
        mustChangePassword: false,
        passwordChangedAt: new Date(),
      },
    });
    if (req.user.isMainAdmin || req.user.isSubAdmin) {
      await logAdminAction({ actorId: user.id, action: 'admin.password.change', targetType: 'user', targetId: user.id, ip: req.ip });
    }
    const roles = await getApprovedRoles(user.id);
    // Fresh token for this session only; all other sessions are now invalid.
    return res.json({ ok: true, token: signToken(updated, roles), mustChangePassword: false });
  } catch (e) { next(e); }
};

// ---- Password reset (forgot password) ----
// Always answers the same way whether or not the email exists. Only the
// SHA-256 hash of a random single-use token (30 min) is stored. Delivery
// needs a mailer: set RESET_MAILER_URL / wire an email provider to receive
// { email, resetToken } server-side (see docs/ADMIN_SYSTEM.md). The raw
// token is NEVER returned in the API response.

const RESET_TTL_MS = 30 * 60 * 1000;
const hashResetToken = (t) => crypto.createHash('sha256').update(t).digest('hex');

exports.forgotPassword = async (req, res, next) => {
  try {
    const { email } = req.body || {};
    const generic = { ok: true, message: 'If that email has an account, a password reset link has been sent.' };
    if (!isText(email) || email.length > 254) return res.json(generic);
    const user = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
    if (!user) return res.json(generic);

    const rawToken = crypto.randomBytes(32).toString('base64url');
    await prisma.$transaction([
      prisma.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: new Date() },
      }),
      prisma.passwordResetToken.create({
        data: { userId: user.id, tokenHash: hashResetToken(rawToken), expiresAt: new Date(Date.now() + RESET_TTL_MS) },
      }),
    ]);

    if (process.env.RESET_MAILER_URL) {
      // Server-to-server delivery to the team's mailer; failure is logged,
      // never surfaced (it would reveal that the account exists).
      try {
        await fetch(process.env.RESET_MAILER_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(process.env.RESET_MAILER_KEY ? { Authorization: `Bearer ${process.env.RESET_MAILER_KEY}` } : {}) },
          body: JSON.stringify({ email: user.email, resetToken: rawToken, expiresInMinutes: 30 }),
        });
      } catch (err) { console.error('Reset mailer failed:', err.message); }
    } else {
      console.warn('Password reset requested but RESET_MAILER_URL is not configured; no email sent.');
    }
    return res.json(generic);
  } catch (e) { next(e); }
};

exports.resetPassword = async (req, res, next) => {
  try {
    const { token, newPassword } = req.body || {};
    if (!isText(token) || !isText(newPassword)) {
      return res.status(400).json({ error: 'token and newPassword are required' });
    }
    const record = await prisma.passwordResetToken.findUnique({
      where: { tokenHash: hashResetToken(token) },
      include: { user: true },
    });
    if (!record || record.usedAt || record.expiresAt < new Date()) {
      return res.status(400).json({ error: 'This reset link is invalid or has expired. Request a new one.' });
    }
    const roles = await getApprovedRoles(record.userId);
    const policyError = validateNewPassword(newPassword, { admin: isMainAdminRoles(roles) || isSubAdminRoles(roles) });
    if (policyError) return res.status(400).json({ error: policyError });

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await prisma.$transaction([
      prisma.passwordResetToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
      prisma.user.update({
        where: { id: record.userId },
        data: { passwordHash, tokenVersion: { increment: 1 }, mustChangePassword: false, passwordChangedAt: new Date() },
      }),
    ]);
    await logAdminAction({ actorId: record.userId, action: 'password.reset', targetType: 'user', targetId: record.userId, ip: req.ip });
    return res.json({ ok: true, message: 'Password updated. Sign in with your new password.' });
  } catch (e) { next(e); }
};
