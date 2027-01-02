const { addDays, isBefore, differenceInDays } = require('date-fns');
const Subscription = require('../models/Subscription');
const JobRun = require('../models/JobRun');
const notificationService = require('../services/notificationService');
const emailService = require('../services/emailService');

const DAILY_JOB_NAME = 'daily_lifecycle';
const LOCK_TTL_MS = 10 * 60 * 1000; // 10 minutes — auto-recovers stale locks after crashes

const getUtcDateKey = (date = new Date()) => date.toISOString().slice(0, 10);

const acquireJobLock = async (jobName, runKey) => {
  const now = new Date();
  const lockedUntil = new Date(now.getTime() + LOCK_TTL_MS);

  try {
    await JobRun.findOneAndUpdate(
      {
        jobName,
        lastCompletedKey: { $ne: runKey },
        $or: [
          { status: { $ne: 'running' } },
          { lockedUntil: { $lt: now } },
        ],
      },
      {
        $set: {
          status: 'running',
          activeRunKey: runKey,
          lockedUntil,
          startedAt: now,
          lastError: null,
        },
        $setOnInsert: {
          jobName,
        },
      },
      {
        upsert: true,
        new: true,
      }
    );

    return { acquired: true, reason: null, completedAt: null };
  } catch (error) {
    if (error.code === 11000) {
      const existing = await JobRun.findOne({ jobName }).lean();
      if (existing?.lastCompletedKey === runKey && existing.status !== 'running') {
        return { acquired: false, reason: 'already_completed', completedAt: existing.completedAt };
      }
      return { acquired: false, reason: 'already_running', completedAt: null };
    }
    throw error;
  }
};

const releaseJobLock = async (jobName, runKey, error = null) => {
  const update = error
    ? {
        status: 'failed',
        activeRunKey: null,
        lockedUntil: null,
        completedAt: new Date(),
        lastError: String(error.message || error).slice(0, 500),
      }
    : {
        status: 'completed',
        activeRunKey: null,
        lastCompletedKey: runKey,
        lockedUntil: null,
        completedAt: new Date(),
        lastError: null,
      };

  // Only release the lock if this run still owns it
  await JobRun.findOneAndUpdate({ jobName, activeRunKey: runKey }, { $set: update });
};

/**
 * Run all daily lifecycle & notification jobs with MongoDB-backed locking and idempotency.
 * Designed to be called by an external cron service via HTTP endpoint.
 */
const runAllDailyJobs = async ({ runKey = getUtcDateKey() } = {}) => {
  const lock = await acquireJobLock(DAILY_JOB_NAME, runKey);
  if (!lock.acquired) {
    console.log(`⏭️ Skipping daily jobs (${lock.reason}) for runKey=${runKey}`);
    return {
      executed: false,
      skipped: true,
      reason: lock.reason,
      runKey,
      completedAt: lock.completedAt,
    };
  }

  console.log(`⏰ Running daily lifecycle & notification jobs (runKey=${runKey})...`);
  let jobError = null;
  try {
    await runUpcomingPaymentAlerts();
    await runTrialEndingAlerts();
    await runUnusedSubscriptionAlerts();
    await runLifecycleTransitions();
    console.log('✅ Daily jobs completed');
    return { executed: true, skipped: false, reason: null, runKey };
  } catch (error) {
    jobError = error;
    console.error('❌ Daily jobs error:', error.message);
    throw error; // Re-throw so the HTTP route can return a 500
  } finally {
    await releaseJobLock(DAILY_JOB_NAME, runKey, jobError).catch((err) => {
      console.error('❌ Failed to release daily job lock:', err.message);
    });
  }
};

/**
 * Alert: Upcoming payments in next 3 days
 */
const runUpcomingPaymentAlerts = async () => {
  const now = new Date();
  const threeDaysOut = addDays(now, 3);

  const subs = await Subscription.find({
    status: { $in: ['active', 'trial'] },
    nextPaymentDate: { $gte: now, $lte: threeDaysOut },
  }).populate('userId', '_id email');

  for (const sub of subs) {
    const daysUntil = differenceInDays(new Date(sub.nextPaymentDate), now);
    const { created } = await notificationService.createNotificationWithStatus({
      userId: sub.userId._id,
      subscriptionId: sub._id,
      title: `Payment due${daysUntil === 0 ? ' today' : ` in ${daysUntil} day${daysUntil > 1 ? 's' : ''}`}`,
      message: `${sub.name} payment of ₹${sub.cost} is ${daysUntil === 0 ? 'due today' : `coming up in ${daysUntil} day${daysUntil > 1 ? 's' : ''}`}.`,
      type: 'upcoming',
      triggerDate: new Date(sub.nextPaymentDate),
    });

    // Send email reminder only when this alert is newly created (prevents duplicate emails on retry)
    if (created && sub.userId.email) {
      await emailService.sendRenewalReminder(sub.userId.email, {
        appName: sub.name,
        plan: sub.billingCycle,
        renewalDate: sub.nextPaymentDate,
        cost: sub.cost,
      });
    }
  }
};

/**
 * Alert: Trial ending in next 3 days
 */
const runTrialEndingAlerts = async () => {
  const now = new Date();
  const threeDaysOut = addDays(now, 3);

  const subs = await Subscription.find({
    status: 'trial',
    trialEndDate: { $gte: now, $lte: threeDaysOut },
  }).populate('userId', '_id');

  for (const sub of subs) {
    const daysUntil = differenceInDays(new Date(sub.trialEndDate), now);
    await notificationService.createNotification({
      userId: sub.userId._id,
      subscriptionId: sub._id,
      title: `Trial ending${daysUntil === 0 ? ' today' : ` in ${daysUntil} day${daysUntil > 1 ? 's' : ''}`}`,
      message: `${sub.name} trial ends soon. Decide whether to keep or cancel.`,
      type: 'trial_ending',
      triggerDate: new Date(sub.trialEndDate),
    });
  }
};

/**
 * Alert: Unused subscriptions (no interaction in 30+ days)
 */
const runUnusedSubscriptionAlerts = async () => {
  const thirtyDaysAgo = addDays(new Date(), -30);

  const subs = await Subscription.find({
    status: 'active',
    lastInteractedAt: { $lt: thirtyDaysAgo },
  }).populate('userId', '_id');

  const triggerDate = notificationService.normalizeTriggerDate(new Date());

  for (const sub of subs) {
    const daysSince = differenceInDays(new Date(), new Date(sub.lastInteractedAt));
    await notificationService.createNotification({
      userId: sub.userId._id,
      subscriptionId: sub._id,
      title: 'Unused subscription detected',
      message: `${sub.name} hasn't been interacted with in ${daysSince} days. Consider cancelling?`,
      type: 'unused_sub',
      triggerDate,
    });
  }
};

/**
 * Lifecycle: Auto-transition subscription statuses
 */
const runLifecycleTransitions = async () => {
  const now = new Date();

  // Trial → Expiring (when trial ends)
  await Subscription.updateMany(
    { status: 'trial', trialEndDate: { $lt: now } },
    { status: 'expiring' }
  );

  // Expiring → Active (auto-advance nextPaymentDate for active subs past due)
  const overdue = await Subscription.find({
    status: { $in: ['active'] },
    nextPaymentDate: { $lt: now },
  });

  for (const sub of overdue) {
    // Advance to next cycle
    let next = new Date(sub.nextPaymentDate);
    while (isBefore(next, now)) {
      if (sub.billingCycle === 'monthly') next = addDays(next, 30);
      else if (sub.billingCycle === 'yearly') next = addDays(next, 365);
      else next = addDays(next, sub.customCycleDays || 30);
    }
    // Conditional update avoids overwriting concurrent user edits to nextPaymentDate
    await Subscription.updateOne(
      { _id: sub._id, status: 'active', nextPaymentDate: sub.nextPaymentDate },
      { $set: { nextPaymentDate: next } }
    );
  }
};

module.exports = { runAllDailyJobs };
