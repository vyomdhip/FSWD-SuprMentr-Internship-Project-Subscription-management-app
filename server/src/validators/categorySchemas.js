const { z } = require('zod');

const createCategorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Category name is required')
    .max(50, 'Category name must be at most 50 characters'),
  color: z
    .string()
    .trim()
    .regex(
      /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/,
      'Color must be a valid hex code'
    )
    .optional(),
  icon: z.string().trim().min(1, 'Icon cannot be empty').max(16).optional(),
});

module.exports = { createCategorySchema };
