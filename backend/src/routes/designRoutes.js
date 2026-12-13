const express = require('express');
const designs = require('../controllers/designController');
const { authenticate } = require('../middleware/auth');
const { perUserLimit } = require('../middleware/rateLimit');

const router = express.Router();

router.use(authenticate);

router.get('/', designs.list);
router.post(
  '/',
  perUserLimit({ max: 60, windowMs: 60 * 60 * 1000, message: 'Too many saved designs. Please try again later.' }),
  designs.create
);
router.get('/:id', designs.get);
router.patch('/:id', designs.update);
router.delete('/:id', designs.remove);
router.post('/:id/share', designs.share);
router.delete('/:id/share', designs.unshare);

module.exports = router;
