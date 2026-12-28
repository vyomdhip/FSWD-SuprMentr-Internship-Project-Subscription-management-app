const { z } = require('zod');

const listNotificationsQuerySchema = z.object({
  unreadOnly: z.enum(['true', 'false']).optional(),
});

module.exports = { listNotificationsQuerySchema };
