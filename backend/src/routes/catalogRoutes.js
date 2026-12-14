const express = require('express');
const router = express.Router();
const catalog = require('../controllers/catalogController');
const { perIpLimit } = require('../middleware/rateLimit');
// Public catalogue is read-only and cacheable, but still bound scraping/DoS per address.
router.use(perIpLimit({ max: 300, windowMs: 15 * 60 * 1000 }));

router.get('/categories', catalog.getCategories);
router.get('/products', catalog.getProducts);
router.get('/products/:id', catalog.getProductById);

module.exports = router;