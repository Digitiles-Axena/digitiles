// Password policy + demo-password guard. Passwords are only ever received
// over the API / server environment, hashed with bcrypt, and never logged.

const DEMO_PASSWORDS = new Set([
  'demo1234', 'demo12345', 'password', 'password123', 'admin', 'admin123',
  'changeme', 'change-me-to-a-strong-password', 'letmein', 'digitiles123',
]);

const isDemoPassword = (pw) => typeof pw === 'string' && DEMO_PASSWORDS.has(pw.trim().toLowerCase());
const isProduction = () => process.env.NODE_ENV === 'production';

/**
 * In production a known demo/placeholder password can never sign in, even if
 * an old seeded/demo account still has it. The account must rotate through
 * change-password (with a real current password) or the reset flow.
 */
const demoLoginBlocked = (pw) => isProduction() && isDemoPassword(pw);

/** Returns an error string, or null when acceptable. Admins: 14+ chars. */
function validateNewPassword(pw, { admin = false } = {}) {
  if (typeof pw !== 'string' || !pw) return 'newPassword is required';
  const min = admin ? 14 : 12;
  if (pw.length < min) return `Password must be at least ${min} characters`;
  if (Buffer.byteLength(pw, 'utf8') > 72) return 'Password must be at most 72 bytes';
  if (isDemoPassword(pw)) return 'That is a demo/placeholder password. Choose a unique password.';
  return null;
}

module.exports = { DEMO_PASSWORDS, isDemoPassword, isProduction, demoLoginBlocked, validateNewPassword };
