const express = require('express');
const router = express.Router();
const subscriptionController = require('../controllers/subscriptionController');
const authMiddleware = require('../middlewares/authMiddleware');
const { maintenanceMiddleware } = require('../middlewares/maintenanceMiddleware');
const validate = require('../middlewares/validate');
const { idParamSchema } = require('../validators/commonSchemas');
const {
  createSubscriptionSchema,
  updateSubscriptionSchema,
  listSubscriptionsQuerySchema,
} = require('../validators/subscriptionSchemas');

// All routes require authentication + maintenance check
router.use(authMiddleware, maintenanceMiddleware);

router.get('/', validate(listSubscriptionsQuerySchema, 'query'), subscriptionController.list);
router.get('/:id', validate(idParamSchema, 'params'), subscriptionController.get);
router.post('/', validate(createSubscriptionSchema), subscriptionController.create);
router.put(
  '/:id',
  validate(idParamSchema, 'params'),
  validate(updateSubscriptionSchema),
  subscriptionController.update
);
router.delete('/:id', validate(idParamSchema, 'params'), subscriptionController.remove);

module.exports = router;
