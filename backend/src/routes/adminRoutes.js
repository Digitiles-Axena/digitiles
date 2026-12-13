const express = require('express');
const { listForAdmin, review } = require('../controllers/roleApplicationController');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate, requireRole('ADMIN'));

router.get('/role-applications', listForAdmin);
router.patch('/role-applications/:id', review);

module.exports = router;