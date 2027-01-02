const express = require('express');
const router = express.Router();
const { runAllDailyJobs } = require('../jobs/lifecycleJobs');

/**
 * GET or POST /api/cron/daily
 * Secured endpoint for external cron services (e.g., cron-job.org, Render Cron Job).
 * Expects: Authorization: Bearer <CRON_SECRET> OR ?key=<CRON_SECRET> / ?secret=<CRON_SECRET>
 */
const handleDailyCron = async (req, res) => {
  // ── Auth check ──
  const authHeader = req.headers.authorization;
  const querySecret = req.query.key || req.query.secret;
  const expectedSecret = process.env.CRON_SECRET;

  const isAuthorized =
    Boolean(expectedSecret) &&
    (authHeader === `Bearer ${expectedSecret}` || querySecret === expectedSecret);

  if (!isAuthorized) {
    console.warn(`[Cron] Unauthorized daily cron trigger attempt from ${req.ip}`);
    return res.status(401).json({
      success: false,
      message: 'Unauthorized. Provide valid Authorization header or ?key=<CRON_SECRET>',
    });
  }

  // ── Optional Idempotency-Key (defaults to today's UTC date YYYY-MM-DD) ──
  const rawIdempotencyKey =
    req.headers['idempotency-key'] !== undefined
      ? req.headers['idempotency-key']
      : req.headers['x-idempotency-key'];
  let runKey;
  if (rawIdempotencyKey !== undefined) {
    if (typeof rawIdempotencyKey !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Invalid Idempotency-Key header',
      });
    }
    const trimmedKey = rawIdempotencyKey.trim();
    if (!trimmedKey || trimmedKey.length > 128) {
      return res.status(400).json({
        success: false,
        message: 'Idempotency-Key must be between 1 and 128 characters',
      });
    }
    runKey = trimmedKey;
  }

  // ── Run jobs ──
  try {
    console.log('[Cron] Triggering daily lifecycle jobs via HTTP endpoint...');
    const result = await runAllDailyJobs(runKey ? { runKey } : undefined);

    if (result.skipped && result.reason === 'already_running') {
      return res.status(409).json({
        success: false,
        message: 'Daily jobs are already running',
        runKey: result.runKey,
      });
    }

    if (result.skipped && result.reason === 'already_completed') {
      return res.status(200).json({
        success: true,
        skipped: true,
        message: 'Daily jobs already completed for this runKey',
        runKey: result.runKey,
        completedAt: result.completedAt,
      });
    }

    return res.status(200).json({
      success: true,
      skipped: false,
      message: 'Daily jobs completed successfully',
      runKey: result.runKey,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[Cron] Daily jobs execution failed:', error.message);
    return res.status(500).json({
      success: false,
      message: 'Daily jobs failed',
      error: error.message,
    });
  }
};

router.get('/daily', handleDailyCron);
router.post('/daily', handleDailyCron);

module.exports = router;
