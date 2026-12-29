const express = require('express');
const router = express.Router();
const notificationController = require('../controllers/notificationController');
const authMiddleware = require('../middlewares/authMiddleware');
const { maintenanceMiddleware } = require('../middlewares/maintenanceMiddleware');
const validate = require('../middlewares/validate');
const { idParamSchema } = require('../validators/commonSchemas');
const { listNotificationsQuerySchema } = require('../validators/notificationSchemas');

router.use(authMiddleware, maintenanceMiddleware);
router.get('/', validate(listNotificationsQuerySchema, 'query'), notificationController.list);
router.put('/:id/read', validate(idParamSchema, 'params'), notificationController.markAsRead);
router.put('/read-all', notificationController.markAllAsRead);

module.exports = router;
