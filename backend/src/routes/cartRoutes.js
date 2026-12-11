const express = require('express');
const cart = require('../controllers/cartController');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);

router.get('/', cart.get);
router.post('/', cart.add);
router.patch('/:id', cart.update);
router.delete('/:id', cart.remove);

module.exports = router;