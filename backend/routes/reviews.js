const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const authMiddleware = require('../middleware/auth');
const googleReviewService = require('../services/googleReviewService');

/**
 * Secret verification middleware for automated cron jobs and webhooks
 */
function verifySyncSecret(req, res, next) {
  const providedSecret =
    req.query.secret ||
    req.headers['x-google-secret'] ||
    (req.body && req.body.secret);

  const validSecret = process.env.GOOGLE_SYNC_SECRET || 'trimurti_google_secret_2026';

  if (providedSecret && providedSecret === validSecret) {
    return next();
  }

  // Also allow authenticated staff / admin users
  return authMiddleware(req, res, (err) => {
    if (!err && req.user) {
      return next();
    }
    return res.status(401).json({
      error: 'Unauthorized',
      message: 'Invalid or missing sync secret. Pass ?secret=trimurti_google_secret_2026 or authenticate as admin.'
    });
  });
}

/**
 * GET /api/reviews/google-sync
 * POST /api/reviews/google-sync
 * Scheduled Cron Sync Endpoint (cron-job.org / external cron)
 */
const handleGoogleSync = async (req, res) => {
  try {
    console.log(`[GOOGLE REVIEW SYNC] Sync triggered via ${req.method} from ${req.ip}`);
    const result = await googleReviewService.syncGoogleReviews();
    return res.status(200).json(result);
  } catch (err) {
    console.error('[GOOGLE REVIEW SYNC ERROR]', err);
    return res.status(500).json({
      success: false,
      error: 'Google review synchronization encountered an internal error',
      message: err.message
    });
  }
};

router.get('/google-sync', verifySyncSecret, handleGoogleSync);
router.post('/google-sync', verifySyncSecret, handleGoogleSync);

/**
 * GET /api/reviews
 * Returns synced Google reviews from database
 */
router.get('/', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, review_id, reviewer_name, reviewer_photo_url, star_rating, comment, 
              reply_comment, reply_updated_at, is_replied, review_created_at, created_at
       FROM google_reviews 
       ORDER BY review_created_at DESC 
       LIMIT 50`
    );
    res.json(result.rows);
  } catch (err) {
    console.error('[REVIEWS GET ERROR]', err);
    res.status(500).json({ error: 'Failed to retrieve reviews' });
  }
});

/**
 * POST /api/reviews/preview-reply
 * Test generating an AI review reply without posting to Google
 */
router.post('/preview-reply', verifySyncSecret, async (req, res) => {
  try {
    const { reviewerName, starRating, comment } = req.body;
    const reply = await googleReviewService.generateAiReviewReply({
      reviewerName: reviewerName || 'Sports Player',
      starRating: starRating || 5,
      comment: comment || 'Awesome turf and great lighting for evening matches!'
    });
    res.json({ success: true, reply });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
