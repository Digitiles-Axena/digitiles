const express = require('express');
const {
  createCategory,
  updateCategory,
  deleteCategory,
  createProduct,
  updateProduct,
  deleteProduct,
} = require('../controllers/adminCatalogController');
const { authenticate, requirePermission } = require('../middleware/auth');
const { PERMISSIONS } = require('../services/permissions');
const { auditMutations } = require('../services/audit');

const router = express.Router();

// Catalogue control: main admin, or sub-admin granted catalog.manage.
router.use(authenticate, requirePermission(PERMISSIONS.CATALOG_MANAGE), auditMutations('admin.catalog'));

router.post('/categories', createCategory);
router.patch('/categories/:id', updateCategory);
router.delete('/categories/:id', deleteCategory);

router.post('/products', createProduct);
router.patch('/products/:id', updateProduct);
router.delete('/products/:id', deleteProduct);

module.exports = router;