require('dotenv').config();
const bcrypt = require('bcryptjs');
const prisma = require('../config/prisma');

async function main() {
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) {
    throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD in .env');
  }
  // The admin account controls the whole platform: no short, placeholder or demo passwords.
  const weak = ['change-me-to-a-strong-password', 'demo1234', 'password', 'admin'];
  if (password.length < 14 || weak.some((w) => password.toLowerCase().includes(w))) {
    throw new Error('ADMIN_PASSWORD must be at least 14 characters and not a placeholder or demo password.');
  }
  if (Buffer.byteLength(password, 'utf8') > 72) {
    throw new Error('ADMIN_PASSWORD must be at most 72 bytes (bcrypt ignores the rest).');
  }

  const adminRole = await prisma.role.findUnique({ where: { name: 'ADMIN' } });
  if (!adminRole) throw new Error('ADMIN role missing. Run: npx prisma db seed');

  const emailOwner = await prisma.user.findUnique({ where: { email } });
  if (emailOwner && emailOwner.username !== 'admin') {
    throw new Error(
      `The email ${email} already belongs to the user "${emailOwner.username}". Choose a different ADMIN_EMAIL.`
    );
  }

  const passwordHash = await bcrypt.hash(password, 10);

  const user = await prisma.user.upsert({
    where: { username: 'admin' },
    update: { email, passwordHash },
    create: { username: 'admin', email, passwordHash },
  });

  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: user.id, roleId: adminRole.id } },
    update: { status: 'APPROVED' },
    create: { userId: user.id, roleId: adminRole.id, status: 'APPROVED', isDefault: true },
  });

  console.log(`Admin ready: ${user.email}`);
}

main()
  .catch((e) => {
    console.error(e.message);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());