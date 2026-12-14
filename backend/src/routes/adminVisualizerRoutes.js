const express = require('express');
const { adminList, adminCreate, adminReview, adminDelete } = require('../controllers/visualizerAssetController');
const { authenticate, requirePermission } = require('../middleware/auth');
const { PERMISSIONS } = require('../services/permissions');
const { auditMutations } = require('../services/audit');

const router = express.Router();

// Visualizer asset review: main admin, or sub-admin granted visualizer.review.
router.use(authenticate, requirePermission(PERMISSIONS.VISUALIZER_REVIEW), auditMutations('admin.visualizer_assets'));

router.get('/', adminList);
router.post('/', adminCreate);
router.patch('/:id', adminReview);
router.delete('/:id', adminDelete);

module.exports = router;
