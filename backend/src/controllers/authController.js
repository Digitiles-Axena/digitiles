const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const prisma = require('../config/prisma');

// Roles in the token are only a hint for the frontend: the API reloads them from the database on every request.
function signToken(user, roles) {
  return jwt.sign(
    { sub: user.id, roles },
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
  return res.json({ id: user.id, username: user.username, email: user.email, roles });
};