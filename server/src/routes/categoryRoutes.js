const express = require('express');
const router = express.Router();
const categoryController = require('../controllers/categoryController');
const authMiddleware = require('../middlewares/authMiddleware');
const { maintenanceMiddleware } = require('../middlewares/maintenanceMiddleware');
const validate = require('../middlewares/validate');
const { createCategorySchema } = require('../validators/categorySchemas');

router.use(authMiddleware, maintenanceMiddleware);

router.get('/', categoryController.list);
router.post('/', validate(createCategorySchema), categoryController.create);

module.exports = router;
