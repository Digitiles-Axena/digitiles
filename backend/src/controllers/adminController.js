const prisma = require('../config/prisma');
const { PERMISSIONS, GRANTABLE_PERMISSIONS, MAIN_ONLY_PERMISSIONS, validateGrants, isMainAdminRoles } = require('../services/permissions');
const { logAdminAction } = require('../services/audit');

// Main-admin ecosystem overview + business analytics, and sub-admin
// management. Every number below comes from a real table; where the schema
// has no data (e.g. commission — no commission field exists yet) the API
// says so with null + a note instead of inventing a figure.

const num = (d) => (d === null || d === undefined ? 0 : Number(d));
const daysParam = (req) => {
  const d = Number(req.query.days ?? 30);
  return Number.isInteger(d) && d >= 1 && d <= 365 ? d : null;
};
const since = (days) => new Date(Date.now() - days * 24 * 60 * 60 * 1000);
const pageParams = (req) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
  return { page, limit, skip: (page - 1) * limit };
};

async function usersByRole() {
  const rows = await prisma.userRole.groupBy({
    by: ['roleId', 'status'],
    _count: { _all: true },
  });
  const roles = await prisma.role.findMany({ select: { id: true, name: true } });
  const nameOf = new Map(roles.map((r) => [r.id, r.name]));
  const out = {};
  for (const r of rows) {
    const name = nameOf.get(r.roleId) || `role:${r.roleId}`;
    out[name] = out[name] || {};
    out[name][r.status] = r._count._all;
  }
  return out;
}

exports.overview = async (req, res, next) => {
  try {
    const [totalUsers, byRole, pendingRoleApps, products, categories, listings, listingsInStock,
      ordersByStatus, revenue, pendingAssets, designs, recentAudit] = await Promise.all([
      prisma.user.count(),
      usersByRole(),
      prisma.roleApplication.count({ where: { status: 'PENDING' } }),
      prisma.product.count(),
      prisma.category.count(),
      prisma.partnerProduct.count(),
      prisma.partnerProduct.count({ where: { availability: 'IN_STOCK' } }),
      prisma.order.groupBy({ by: ['status'], _count: { _all: true }, _sum: { totalAmount: true } }),
      // Gross merchandise value of non-cancelled orders. This is partner
      // sales value passing through the platform, NOT DigiTiles income.
      prisma.order.aggregate({ where: { status: { not: 'CANCELLED' } }, _sum: { totalAmount: true }, _count: { _all: true } }),
      prisma.visualizerAsset.count({ where: { status: 'PENDING' } }),
      prisma.design.count(),
      req.user.isMainAdmin && prisma.adminAuditLog
        ? prisma.adminAuditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 10 })
        : Promise.resolve([]),
    ]);
    res.json({
      generatedAt: new Date(),
      users: { total: totalUsers, byRole },
      approvals: { pendingRoleApplications: pendingRoleApps, pendingVisualizerAssets: pendingAssets },
      catalogue: { products, categories },
      listings: { total: listings, inStock: listingsInStock, outOfStock: listings - listingsInStock },
      orders: {
        byStatus: Object.fromEntries(ordersByStatus.map((o) => [o.status, { count: o._count._all, totalAmount: num(o._sum.totalAmount) }])),
        grossMerchandiseValue: num(revenue._sum.totalAmount),
        countedOrders: revenue._count._all,
        commission: null,
        commissionNote: 'No commission is recorded in the schema yet, so platform commission/income cannot be reported. Add a commission field on orders before showing it.',
      },
      designs: { total: designs },
      recentAdminActivity: recentAudit,
    });
  } catch (e) { next(e); }
};

exports.analytics = async (req, res, next) => {
  const days = daysParam(req);
  if (!days) return res.status(400).json({ error: 'days must be an integer between 1 and 365' });
  try {
    const from = since(days);
    const [newUsers, orders, orderItems, vizEvents, roleApps] = await Promise.all([
      prisma.user.findMany({ where: { createdAt: { gte: from } }, select: { createdAt: true } }),
      prisma.order.findMany({ where: { createdAt: { gte: from } }, select: { createdAt: true, status: true, totalAmount: true } }),
      prisma.orderItem.findMany({
        where: { order: { createdAt: { gte: from }, status: { not: 'CANCELLED' } } },
        select: { partnerId: true, productName: true, quantityBoxes: true, pricePerBox: true },
      }),
      prisma.visualizerEvent.groupBy({ by: ['type'], where: { createdAt: { gte: from } }, _count: { _all: true } }),
      prisma.roleApplication.groupBy({ by: ['status'], where: { appliedAt: { gte: from } }, _count: { _all: true } }),
    ]);

    // Daily series, zero-filled so empty days are honestly 0, not missing.
    const dayKey = (d) => d.toISOString().slice(0, 10);
    const series = new Map();
    for (let i = days - 1; i >= 0; i--) {
      const k = dayKey(new Date(Date.now() - i * 86400000));
      series.set(k, { date: k, newUsers: 0, orders: 0, grossMerchandiseValue: 0 });
    }
    for (const u of newUsers) { const s = series.get(dayKey(u.createdAt)); if (s) s.newUsers++; }
    for (const o of orders) {
      const s = series.get(dayKey(o.createdAt));
      if (s) { s.orders++; if (o.status !== 'CANCELLED') s.grossMerchandiseValue += num(o.totalAmount); }
    }

    const byPartner = new Map(); const byProduct = new Map();
    for (const i of orderItems) {
      const value = num(i.pricePerBox) * i.quantityBoxes;
      const p = byPartner.get(i.partnerId) || { partnerId: i.partnerId, boxes: 0, grossValue: 0 };
      p.boxes += i.quantityBoxes; p.grossValue += value; byPartner.set(i.partnerId, p);
      const pr = byProduct.get(i.productName) || { productName: i.productName, boxes: 0, grossValue: 0 };
      pr.boxes += i.quantityBoxes; pr.grossValue += value; byProduct.set(i.productName, pr);
    }
    const top = (m) => [...m.values()].sort((a, b) => b.grossValue - a.grossValue).slice(0, 10);

    res.json({
      days, from, generatedAt: new Date(),
      totals: {
        newUsers: newUsers.length,
        orders: orders.length,
        grossMerchandiseValue: orders.filter((o) => o.status !== 'CANCELLED').reduce((a, o) => a + num(o.totalAmount), 0),
        commission: null,
        commissionNote: 'Commission is not recorded in the schema yet; gross merchandise value is partner sales value, not DigiTiles income.',
      },
      daily: [...series.values()],
      ordersByStatus: Object.fromEntries(
        [...new Set(orders.map((o) => o.status))].map((st) => [st, orders.filter((o) => o.status === st).length])
      ),
      topPartners: top(byPartner),
      topProducts: top(byProduct),
      visualizerEvents: Object.fromEntries(vizEvents.map((v) => [v.type, v._count._all])),
      roleApplications: Object.fromEntries(roleApps.map((r) => [r.status, r._count._all])),
      empty: newUsers.length === 0 && orders.length === 0,
    });
  } catch (e) { next(e); }
};

exports.listUsers = async (req, res, next) => {
  try {
    const { page, limit, skip } = pageParams(req);
    const [total, users] = await Promise.all([
      prisma.user.count(),
      prisma.user.findMany({
        skip, take: limit, orderBy: { createdAt: 'desc' },
        select: {
          id: true, username: true, email: true, createdAt: true, mustChangePassword: true,
          userRoles: { select: { status: true, role: { select: { name: true } } } },
        },
      }),
    ]);
    res.json({
      page, limit, total,
      users: users.map((u) => ({
        id: u.id, username: u.username, email: u.email, createdAt: u.createdAt,
        mustChangePassword: u.mustChangePassword,
        roles: u.userRoles.map((r) => ({ name: r.role.name, status: r.status })),
      })),
    });
  } catch (e) { next(e); }
};

exports.listOrders = async (req, res, next) => {
  try {
    const { page, limit, skip } = pageParams(req);
    const status = req.query.status;
    const where = status ? { status } : {};
    const [total, orders] = await Promise.all([
      prisma.order.count({ where }),
      prisma.order.findMany({
        where, skip, take: limit, orderBy: { createdAt: 'desc' },
        select: {
          id: true, status: true, paymentMethod: true, totalAmount: true, createdAt: true,
          customer: { select: { id: true, username: true, email: true } },
          items: { select: { productName: true, quantityBoxes: true, pricePerBox: true, partnerId: true } },
        },
      }),
    ]);
    // Delivery address/phone stay out of the list view (personal data).
    res.json({ page, limit, total, orders: orders.map((o) => ({ ...o, totalAmount: num(o.totalAmount) })) });
  } catch (e) { next(e); }
};

exports.listListings = async (req, res, next) => {
  try {
    const { page, limit, skip } = pageParams(req);
    const [total, listings] = await Promise.all([
      prisma.partnerProduct.count(),
      prisma.partnerProduct.findMany({
        skip, take: limit, orderBy: { updatedAt: 'desc' },
        select: {
          id: true, pricePerBox: true, stockBoxes: true, availability: true, updatedAt: true,
          partner: { select: { id: true, username: true, email: true } },
          product: { select: { id: true, name: true, sku: true } },
        },
      }),
    ]);
    res.json({ page, limit, total, listings: listings.map((l) => ({ ...l, pricePerBox: num(l.pricePerBox) })) });
  } catch (e) { next(e); }
};

// ---- Sub-admin management (main admin only; enforced by route) ----

async function targetUser(req, res) {
  const { userId, email } = req.body || {};
  const id = Number(req.params.userId ?? userId);
  const user = Number.isInteger(id) && id > 0
    ? await prisma.user.findUnique({ where: { id }, include: { userRoles: { include: { role: true } } } })
    : typeof email === 'string'
      ? await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() }, include: { userRoles: { include: { role: true } } } })
      : null;
  if (!user) { res.status(404).json({ error: 'User not found (give userId or email of an existing account)' }); return null; }
  const roles = user.userRoles.filter((r) => r.status === 'APPROVED').map((r) => r.role.name);
  if (isMainAdminRoles(roles)) {
    res.status(409).json({ error: 'That account is a main admin and cannot be managed as a sub-admin' });
    return null;
  }
  return user;
}

async function setGrants(tx, userId, permissions, grantedById) {
  await tx.adminPermission.deleteMany({ where: { userId } });
  if (permissions.length) {
    await tx.adminPermission.createMany({
      data: permissions.map((permission) => ({ userId, permission, grantedById })),
    });
  }
}

exports.listSubAdmins = async (req, res, next) => {
  try {
    const subs = await prisma.user.findMany({
      where: { userRoles: { some: { status: 'APPROVED', role: { name: 'SUB_ADMIN' } } } },
      select: {
        id: true, username: true, email: true, createdAt: true,
        adminPermissions: { select: { permission: true, grantedById: true, createdAt: true } },
      },
      orderBy: { id: 'asc' },
    });
    res.json({ subAdmins: subs.map((u) => ({ ...u, permissions: u.adminPermissions.map((p) => p.permission) })) });
  } catch (e) { next(e); }
};

exports.createSubAdmin = async (req, res, next) => {
  try {
    const { permissions, error } = validateGrants(req.body?.permissions);
    if (error) return res.status(400).json({ error });
    const user = await targetUser(req, res);
    if (!user) return;
    const role = await prisma.role.findUnique({ where: { name: 'SUB_ADMIN' } });
    if (!role) return res.status(500).json({ error: 'SUB_ADMIN role missing. Run the migration + seed.' });
    await prisma.$transaction(async (tx) => {
      await tx.userRole.upsert({
        where: { userId_roleId: { userId: user.id, roleId: role.id } },
        update: { status: 'APPROVED' },
        create: { userId: user.id, roleId: role.id, status: 'APPROVED' },
      });
      await setGrants(tx, user.id, permissions, req.user.id);
      await logAdminAction({ actorId: req.user.id, action: 'sub_admin.create', targetType: 'user', targetId: user.id, metadata: { permissions }, ip: req.ip }, tx);
    });
    res.status(201).json({ userId: user.id, email: user.email, role: 'SUB_ADMIN', permissions });
  } catch (e) { next(e); }
};

exports.updateSubAdminPermissions = async (req, res, next) => {
  try {
    const { permissions, error } = validateGrants(req.body?.permissions);
    if (error) return res.status(400).json({ error });
    const user = await targetUser(req, res);
    if (!user) return;
    const isSub = user.userRoles.some((r) => r.role.name === 'SUB_ADMIN' && r.status === 'APPROVED');
    if (!isSub) return res.status(409).json({ error: 'That user is not a sub-admin' });
    await prisma.$transaction(async (tx) => {
      await setGrants(tx, user.id, permissions, req.user.id);
      await logAdminAction({ actorId: req.user.id, action: 'sub_admin.permissions.update', targetType: 'user', targetId: user.id, metadata: { permissions }, ip: req.ip }, tx);
    });
    // Permission reload is per-request, so revocation applies immediately.
    res.json({ userId: user.id, permissions });
  } catch (e) { next(e); }
};

exports.removeSubAdmin = async (req, res, next) => {
  try {
    const user = await targetUser(req, res);
    if (!user) return;
    const subRole = user.userRoles.find((r) => r.role.name === 'SUB_ADMIN');
    if (!subRole) return res.status(409).json({ error: 'That user is not a sub-admin' });
    await prisma.$transaction(async (tx) => {
      await tx.userRole.update({ where: { id: subRole.id }, data: { status: 'SUSPENDED' } });
      await tx.adminPermission.deleteMany({ where: { userId: user.id } });
      // Invalidate their outstanding tokens too.
      await tx.user.update({ where: { id: user.id }, data: { tokenVersion: { increment: 1 } } });
      await logAdminAction({ actorId: req.user.id, action: 'sub_admin.remove', targetType: 'user', targetId: user.id, ip: req.ip }, tx);
    });
    res.json({ userId: user.id, role: 'SUB_ADMIN', status: 'SUSPENDED', permissions: [] });
  } catch (e) { next(e); }
};

exports.auditLog = async (req, res, next) => {
  try {
    const { page, limit, skip } = pageParams(req);
    const [total, entries] = await Promise.all([
      prisma.adminAuditLog.count(),
      prisma.adminAuditLog.findMany({
        skip, take: limit, orderBy: { createdAt: 'desc' },
        include: { actor: { select: { id: true, username: true, email: true } } },
      }),
    ]);
    res.json({ page, limit, total, entries });
  } catch (e) { next(e); }
};

/** Own effective permissions + the grantable catalogue (for frontend gating). */
exports.myPermissions = (req, res) => {
  res.json({
    isMainAdmin: req.user.isMainAdmin,
    isSubAdmin: req.user.isSubAdmin,
    roles: req.user.roles,
    permissions: req.user.permissions,
    grantablePermissions: GRANTABLE_PERMISSIONS,
    mainOnlyPermissions: MAIN_ONLY_PERMISSIONS,
    allPermissions: Object.values(PERMISSIONS),
  });
};
