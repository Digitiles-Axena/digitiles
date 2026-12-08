const express = require('express');
const { tiles } = require('../controllers/calculatorController');

const router = express.Router();

router.post('/tiles', tiles);

module.exports = router;
