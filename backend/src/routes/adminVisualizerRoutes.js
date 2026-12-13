const express = require('express');
const { adminList, adminCreate, adminReview, adminDelete } = require('../controllers/visualizerAssetController');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate, requireRole('ADMIN'));

router.get('/', adminList);
router.post('/', adminCreate);
router.patch('/:id', adminReview);
router.delete('/:id', adminDelete);

module.exports = router;
