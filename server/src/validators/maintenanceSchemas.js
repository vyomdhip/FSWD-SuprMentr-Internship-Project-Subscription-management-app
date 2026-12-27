const { z } = require('zod');

const toggleMaintenanceSchema = z.object({
  isEnabled: z.boolean({
    required_error: 'isEnabled must be a boolean',
    invalid_type_error: 'isEnabled must be a boolean',
  }),
  message: z
    .string()
    .trim()
    .max(500, 'Message must be at most 500 characters')
    .optional()
    .default(''),
});

module.exports = { toggleMaintenanceSchema };
