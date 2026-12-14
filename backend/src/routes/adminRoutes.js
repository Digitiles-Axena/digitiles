const express = require('express');
const { listForAdmin, review } = require('../controllers/roleApplicationController');
const { authenticate, requirePermission } = require('../middleware/auth');
const { PERMISSIONS } = require('../services/permissions');
const { auditMutations } = require('../services/audit');

const router = express.Router();

// Role-application approvals: main admin, or sub-admin granted
// role_applications.review by the main admin.
router.use(authenticate, requirePermission(PERMISSIONS.ROLE_APPLICATIONS_REVIEW), auditMutations('admin.role_applications'));

router.get('/role-applications', listForAdmin);
router.patch('/role-applications/:id', review);

module.exports = router;
