const prisma = require('../config/prisma');

const APPLYABLE = ['PARTNER', 'PROFESSIONAL', 'LOGISTICS'];

exports.apply = async (req, res) => {
  const { role, note } = req.body || {};
  if (!APPLYABLE.includes(role)) {
    return res.status(400).json({ error: `role must be one of: ${APPLYABLE.join(', ')}` });
  }

  const roleRow = await prisma.role.findUnique({ where: { name: role } });
  if (!roleRow) return res.status(500).json({ error: 'Roles are not seeded' });

  const existing = await prisma.userRole.findUnique({
    where: { userId_roleId: { userId: req.user.id, roleId: roleRow.id } },
  });
  if (existing && existing.status === 'APPROVED') {
    return res.status(409).json({ error: 'You already have this role' });
  }

  const pending = await prisma.roleApplication.findFirst({
    where: { userId: req.user.id, appliedRoleId: roleRow.id, status: 'PENDING' },
  });
  if (pending) {
    return res.status(409).json({ error: 'You already have a pending application for this role' });
  }

  const application = await prisma.roleApplication.create({
    data: { userId: req.user.id, appliedRoleId: roleRow.id, note: note || null },
  });
  return res.status(201).json({ id: application.id, role, status: application.status });
};

exports.mine = async (req, res) => {
  const items = await prisma.roleApplication.findMany({
    where: { userId: req.user.id },
    include: { appliedRole: true },
    orderBy: { appliedAt: 'desc' },
  });
  return res.json(
    items.map((a) => ({
      id: a.id,
      role: a.appliedRole.name,
      status: a.status,
      note: a.note,
      appliedAt: a.appliedAt,
      reviewedAt: a.reviewedAt,
    }))
  );
};

exports.listForAdmin = async (req, res) => {
  const status = req.query.status || 'PENDING';
  const items = await prisma.roleApplication.findMany({
    where: { status },
    include: {
      appliedRole: true,
      user: { select: { id: true, username: true, email: true } },
    },
    orderBy: { appliedAt: 'asc' },
  });
  return res.json(
    items.map((a) => ({
      id: a.id,
      user: a.user,
      role: a.appliedRole.name,
      status: a.status,
      note: a.note,
      appliedAt: a.appliedAt,
    }))
  );
};

exports.review = async (req, res) => {
  const id = Number(req.params.id);
  const { decision } = req.body || {};
  if (!Number.isInteger(id)) {
    return res.status(400).json({ error: 'Invalid application id' });
  }
  if (!['APPROVED', 'REJECTED'].includes(decision)) {
    return res.status(400).json({ error: 'decision must be APPROVED or REJECTED' });
  }

  const application = await prisma.roleApplication.findUnique({ where: { id } });
  if (!application) return res.status(404).json({ error: 'Application not found' });
  if (application.status !== 'PENDING') {
    return res.status(409).json({ error: 'Application was already reviewed' });
  }

  await prisma.$transaction(async (tx) => {
    await tx.roleApplication.update({
      where: { id },
      data: { status: decision, reviewedById: req.user.id, reviewedAt: new Date() },
    });
    if (decision === 'APPROVED') {
      await tx.userRole.upsert({
        where: {
          userId_roleId: { userId: application.userId, roleId: application.appliedRoleId },
        },
        update: { status: 'APPROVED' },
        create: {
          userId: application.userId,
          roleId: application.appliedRoleId,
          status: 'APPROVED',
        },
      });
    }
  });

  return res.json({ id, status: decision });
};