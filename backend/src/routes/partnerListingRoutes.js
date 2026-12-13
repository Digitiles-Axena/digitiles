const express = require('express');
const { create, mine, update, remove } = require('../controllers/partnerListingController');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate, requireRole('PARTNER'));

router.get('/', mine);
router.post('/', create);
router.patch('/:id', update);
router.delete('/:id', remove);

module.exports = router;
