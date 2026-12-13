const express = require('express');
const { adminStats, partnerStats } = require('../controllers/visualizerEventController');
const { authenticate, requireRole } = require('../middleware/auth');

// Mounted twice: /api/admin/visualizer (admin) and /api/partner/analytics (partner).
exports.admin = express.Router().get('/stats', authenticate, requireRole('ADMIN'), adminStats);
exports.partner = express.Router().get('/visualizer', authenticate, requireRole('PARTNER'), partnerStats);
