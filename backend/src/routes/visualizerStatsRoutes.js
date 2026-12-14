const express = require('express');
const { adminStats, partnerStats } = require('../controllers/visualizerEventController');
const { authenticate, requireRole, requirePermission } = require('../middleware/auth');
const { PERMISSIONS } = require('../services/permissions');

// Mounted twice: /api/admin/visualizer (admin) and /api/partner/analytics (partner).
exports.admin = express.Router().get('/stats', authenticate, requirePermission(PERMISSIONS.VISUALIZER_STATS), adminStats);
exports.partner = express.Router().get('/visualizer', authenticate, requireRole('PARTNER'), partnerStats);
