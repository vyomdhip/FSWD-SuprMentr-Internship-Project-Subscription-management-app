const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const maintenanceController = require('../controllers/maintenanceController');
const authMiddleware = require('../middlewares/authMiddleware');
const adminMiddleware = require('../middlewares/adminMiddleware');
const validate = require('../middlewares/validate');
const { toggleMaintenanceSchema } = require('../validators/maintenanceSchemas');

// All admin routes require authentication + admin role
router.use(authMiddleware, adminMiddleware);

router.get('/stats', adminController.getStats);

// Maintenance mode management
router.get('/maintenance', maintenanceController.getMaintenanceStatus);
router.put('/maintenance', validate(toggleMaintenanceSchema), maintenanceController.toggleMaintenance);

module.exports = router;
