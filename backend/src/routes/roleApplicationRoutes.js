const express = require('express');
const { apply, mine } = require('../controllers/roleApplicationController');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.post('/', authenticate, apply);
router.get('/mine', authenticate, mine);

module.exports = router;