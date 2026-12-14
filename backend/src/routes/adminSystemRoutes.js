const express = require('express');
const c = require('../controllers/adminController');
const { authenticate, requirePermission, requireMainAdmin } = require('../middleware/auth');
const { PERMISSIONS } = require('../services/permissions');
const { auditMutations } = require('../services/audit');

const router = express.Router();
router.use(authenticate, auditMutations('admin'));

// Any admin (main or sub) may read its own effective permissions.
router.get('/permissions', c.myPermissions);

// Ecosystem overview / business analytics: main admin, or a sub-admin the
// main admin explicitly granted the matching permission.
router.get('/overview', requirePermission(PERMISSIONS.OVERVIEW_VIEW), c.overview);
router.get('/analytics', requirePermission(PERMISSIONS.ANALYTICS_VIEW), c.analytics);
router.get('/users', requirePermission(PERMISSIONS.USERS_VIEW), c.listUsers);
router.get('/orders', requirePermission(PERMISSIONS.ORDERS_VIEW), c.listOrders);
router.get('/listings', requirePermission(PERMISSIONS.LISTINGS_VIEW), c.listListings);

// Sub-admin management and the audit log are main-admin only, never grantable.
router.get('/sub-admins', requireMainAdmin, c.listSubAdmins);
router.post('/sub-admins', requireMainAdmin, c.createSubAdmin);
router.patch('/sub-admins/:userId/permissions', requireMainAdmin, c.updateSubAdminPermissions);
router.delete('/sub-admins/:userId', requireMainAdmin, c.removeSubAdmin);
router.get('/audit-log', requireMainAdmin, c.auditLog);

module.exports = router;
