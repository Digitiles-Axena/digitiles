const express = require('express');
const router = express.Router();
const catalog = require('../controllers/catalogController');

router.get('/categories', catalog.getCategories);
router.get('/products', catalog.getProducts);
router.get('/products/:id', catalog.getProductById);

module.exports = router;