const { z } = require('zod');
const { objectIdSchema } = require('./commonSchemas');

const dateValueSchema = z
  .string()
  .refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid date format')
  .or(z.date());

const httpUrlSchema = z
  .string()
  .url('Invalid URL')
  .refine((val) => {
    try {
      const protocol = new URL(val).protocol;
      return protocol === 'http:' || protocol === 'https:';
    } catch {
      return false;
    }
  }, 'Logo URL must use http or https');

const createSubscriptionSchema = z.object({
  name: z.string().min(1, 'Name is required').max(100).trim(),
  cost: z.number().min(0, 'Cost cannot be negative'),
  billingCycle: z.enum(['monthly', 'yearly', 'custom']),
  customCycleDays: z.number().min(1).nullable().optional(),
  startDate: dateValueSchema.optional(),
  nextPaymentDate: dateValueSchema.optional(),
  categoryId: objectIdSchema,
  status: z.enum(['active', 'trial', 'expiring', 'paused', 'cancelled']).optional(),
  trialEndDate: dateValueSchema.nullable().optional(),
  notes: z.string().max(500).nullable().optional(),
  logoUrl: httpUrlSchema.nullable().optional(),
});

const updateSubscriptionSchema = createSubscriptionSchema.partial();

const listSubscriptionsQuerySchema = z.object({
  status: z
    .enum(['all', 'active', 'trial', 'expiring', 'paused', 'cancelled'])
    .optional(),
  categoryId: z.union([z.literal('all'), objectIdSchema]).optional(),
  search: z
    .string()
    .trim()
    .max(100, 'Search query must be at most 100 characters')
    .optional(),
});

module.exports = {
  createSubscriptionSchema,
  updateSubscriptionSchema,
  listSubscriptionsQuerySchema,
};
