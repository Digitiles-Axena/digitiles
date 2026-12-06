const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const prisma = require('../config/prisma');

function signToken(user, roles) {
  return jwt.sign(
    { sub: user.id, roles },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );
}

async function getApprovedRoles(userId) {
  const userRoles = await prisma.userRole.findMany({
    where: { userId, status: 'APPROVED' },
    include: { role: true },
  });
  return userRoles.map((ur) => ur.role.name);
}

exports.register = async (req, res) => {
  const { username, email, password } = req.body || {};

  if (!username || !email || !password) {
    return res.status(400).json({ error: 'username, email and password are required' });
  }
  if (password.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters' });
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

  if (!email || !password) {
    return res.status(400).json({ error: 'email and password are required' });
  }

  const user = await prisma.user.findUnique({
    where: { email: email.trim().toLowerCase() },
  });

  const valid = user && (await bcrypt.compare(password, user.passwordHash));
  if (!valid) {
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