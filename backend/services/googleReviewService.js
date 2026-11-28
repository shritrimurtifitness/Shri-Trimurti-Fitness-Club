/**
 * Google Business Profile Review Automation Service
 * - Authenticates via OAuth 2.0 Permanent Refresh Token
 * - Syncs reviews from Google Business Profile API
 * - Generates context-aware owner replies with Google Gemini AI
 * - Publishes replies back to Google Maps
 * - Gracefully handles Google Allowlist Quota pending states (Case 0-3671000041644)
 */

const pool = require('../config/db');

let cachedAccessToken = null;
let tokenExpiresAt = 0;

/**
 * Exchanges the permanent refresh token for a fresh Google Bearer access token
 */
async function getGoogleAccessToken() {
  const now = Date.now();
  if (cachedAccessToken && tokenExpiresAt > now + 60000) {
    return cachedAccessToken;
  }

  const clientId = process.env.GOOGLE_BUSINESS_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_BUSINESS_CLIENT_SECRET;
  const refreshToken = process.env.GOOGLE_BUSINESS_REFRESH_TOKEN;

  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error('Missing Google Business OAuth credentials in environment.');
  }

  const postData = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: 'refresh_token'
  }).toString();

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: postData
  });

  const data = await res.json();
  if (!res.ok || !data.access_token) {
    throw new Error(`Failed to refresh Google token: ${data.error_description || data.error || res.statusText}`);
  }

  cachedAccessToken = data.access_token;
  tokenExpiresAt = now + ((data.expires_in || 3600) * 1000);
  return cachedAccessToken;
}

/**
 * Resolves the Google Business account resource name (e.g. accounts/1029384756...)
 */
async function resolveAccountName(accessToken) {
  const explicitAccount = process.env.GOOGLE_BUSINESS_ACCOUNT_ID;
  if (explicitAccount && explicitAccount !== 'accounts/auto' && explicitAccount.startsWith('accounts/')) {
    return explicitAccount;
  }

  // Attempt to query My Business Account Management API
  const res = await fetch('https://mybusinessaccountmanagement.googleapis.com/v1/accounts', {
    headers: { Authorization: `Bearer ${accessToken}` }
  });

  const data = await res.json();
  if (!res.ok) {
    // If quota exceeded (0 QPM allowlist pending), bubble up specific error
    if (res.status === 429 || (data.error && data.error.code === 429)) {
      const err = new Error('GOOGLE_QUOTA_PENDING');
      err.code = 429;
      err.details = data.error;
      throw err;
    }
    throw new Error(`Failed to list Google accounts: ${data.error?.message || res.statusText}`);
  }

  if (data.accounts && data.accounts.length > 0) {
    return data.accounts[0].name;
  }

  throw new Error('No Google Business Profile account found for authorized user.');
}

/**
 * Converts Google star rating string or number to an integer
 */
function normalizeStarRating(starRating) {
  if (typeof starRating === 'number') return starRating;
  switch (starRating) {
    case 'FIVE': return 5;
    case 'FOUR': return 4;
    case 'THREE': return 3;
    case 'TWO': return 2;
    case 'ONE': return 1;
    default: return 5;
  }
}

/**
 * Generates an empathetic, sports-spirited owner reply using Google Gemini AI
 */
async function generateAiReviewReply({ reviewerName, starRating, comment }) {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  const ratingNum = normalizeStarRating(starRating);
  const name = reviewerName || 'Player';

  const systemInstruction = `You are the owner and manager of "Shri Trimurti Fitness Club", a premier sports arena in Koparde, Kolhapur, Maharashtra.
Our arena features professional Cricket Turf and Football Turf with FIFA-grade artificial grass, premium LED floodlights for night matches, and instant online bookings.
Write a genuine, personalized, professional owner reply to a Google Maps review.
Rules:
1. Address the reviewer politely by their first name if available.
2. Match their sentiment:
   - 4-5 Stars: Enthusiastically thank them, celebrate their squad's match on our Cricket Turf or Football Turf, and invite them back.
   - 3 Stars: Thank them sincerely for the honest feedback, reiterate our dedication to turf maintenance & lighting, and invite them to reach out directly to ensure an even better experience next time.
   - 1-2 Stars: Respond with humility and utmost courtesy, apologize for any inconvenience, emphasize our dedication to high player standards in Koparde, and invite them to contact the manager directly at +91 95951 53006 to resolve any issue.
3. Keep the reply concise: exactly 2 to 3 sentences.
4. Sound like an authentic, passionate arena owner. Do not sound generic or robotic. Do not mention that you are an AI.`;

  const userPrompt = `Reviewer: ${name}
Rating: ${ratingNum} out of 5 stars
Review Content: "${comment ? comment.trim() : 'No written comment left, just star rating.'}"

Write the owner reply:`;

  if (apiKey) {
    const candidateModels = ['gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-flash-latest'];
    for (const modelName of candidateModels) {
      try {
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              system_instruction: { parts: [{ text: systemInstruction }] },
              contents: [{ parts: [{ text: userPrompt }] }],
              generationConfig: {
                temperature: 0.7,
                maxOutputTokens: 200,
              }
            })
          }
        );

        const data = await response.json();
        if (data.candidates && data.candidates[0]?.content?.parts?.[0]?.text) {
          return data.candidates[0].content.parts[0].text.trim().replace(/^["']|["']$/g, '');
        }
      } catch (err) {
        console.warn(`[GEMINI REVIEW] ${modelName} attempt failed:`, err.message);
      }
    }
  }

  // Graceful rule-based fallback if Gemini API is unreachable
  if (ratingNum >= 5) {
    return `Thank you so much for the 5-star rating, ${name}! We're thrilled your squad enjoyed the turf and floodlights at Shri Trimurti Fitness Club. Looking forward to hosting your next match in Koparde soon!`;
  } else if (ratingNum === 4) {
    return `Thank you for the great feedback, ${name}! We're glad you had a wonderful game at Shri Trimurti Fitness Club. We're continuously upgrading our turf amenities and hope to see your team back on the pitch soon!`;
  } else {
    return `Hi ${name}, thank you for sharing your feedback. We strive to provide the best player experience at Shri Trimurti Fitness Club in Koparde. Please feel free to reach out to our arena manager at +91 95951 53006 so we can address your experience directly.`;
  }
}

/**
 * Publishes an owner reply back to the Google Business Profile API
 */
async function publishReplyToGoogle({ accountName, locationId, reviewId, replyText, accessToken }) {
  const replyUrl = `https://mybusiness.googleapis.com/v4/${accountName}/locations/${locationId}/reviews/${reviewId}/reply`;

  const res = await fetch(replyUrl, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ comment: replyText })
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(`Failed to post reply to Google: ${data.error?.message || res.statusText}`);
  }
  return data;
}

/**
 * Main review synchronization orchestrator
 */
async function syncGoogleReviews() {
  const locationId = process.env.GOOGLE_BUSINESS_LOCATION_ID || '14203373114359425510';
  let accessToken;

  try {
    accessToken = await getGoogleAccessToken();
  } catch (authErr) {
    return {
      success: false,
      status: 'auth_error',
      message: `Google OAuth error: ${authErr.message}`,
      timestamp: new Date().toISOString()
    };
  }

  let accountName;
  try {
    accountName = await resolveAccountName(accessToken);
  } catch (accErr) {
    if (accErr.message === 'GOOGLE_QUOTA_PENDING' || accErr.code === 429) {
      console.log('[GOOGLE REVIEWS] Google API basic quota pending approval (Case 0-3671000041644). Authenticated successfully.');
      return {
        success: true,
        status: 'pending_quota',
        message: 'Google Business Profile API basic access allowlist pending review by Google (Case 0-3671000041644). OAuth credentials & production token are verified and ready.',
        locationId,
        timestamp: new Date().toISOString()
      };
    }
    return {
      success: false,
      status: 'account_error',
      message: accErr.message,
      timestamp: new Date().toISOString()
    };
  }

  // Fetch reviews for location
  const reviewsUrl = `https://mybusiness.googleapis.com/v4/${accountName}/locations/${locationId}/reviews?pageSize=50`;
  const res = await fetch(reviewsUrl, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });

  const data = await res.json();
  if (!res.ok) {
    if (res.status === 429) {
      return {
        success: true,
        status: 'pending_quota',
        message: 'Google Business API quota pending (Case 0-3671000041644). Production credentials ready.',
        locationId,
        timestamp: new Date().toISOString()
      };
    }
    throw new Error(`Failed to fetch reviews: ${data.error?.message || res.statusText}`);
  }

  const reviews = data.reviews || [];
  let processed = 0;
  let repliedCount = 0;

  for (const r of reviews) {
    const reviewId = r.reviewId;
    const reviewerName = r.reviewer?.displayName || 'Sports Player';
    const reviewerPhoto = r.reviewer?.profilePhotoUrl || null;
    const starRating = normalizeStarRating(r.starRating);
    const comment = r.comment || '';
    const hasExistingReply = Boolean(r.reviewReply && r.reviewReply.comment);
    let replyComment = hasExistingReply ? r.reviewReply.comment : null;
    let replyUpdatedAt = hasExistingReply ? new Date(r.reviewReply.updateTime || Date.now()) : null;
    let isReplied = hasExistingReply;

    // Check if review already processed and replied in our DB
    const existingRow = await pool.query(
      'SELECT is_replied, reply_comment FROM google_reviews WHERE review_id = $1',
      [reviewId]
    );

    if (existingRow.rows.length > 0 && existingRow.rows[0].is_replied) {
      continue;
    }

    // Auto-generate AI reply if unreplied
    if (!isReplied) {
      try {
        const aiReply = await generateAiReviewReply({ reviewerName, starRating, comment });
        await publishReplyToGoogle({
          accountName,
          locationId,
          reviewId,
          replyText: aiReply,
          accessToken
        });
        replyComment = aiReply;
        replyUpdatedAt = new Date();
        isReplied = true;
        repliedCount++;
        console.log(`[GOOGLE REVIEW BOT] Successfully replied to ${reviewerName} (${starRating}★)`);
      } catch (replyErr) {
        console.error(`[GOOGLE REVIEW BOT] Could not reply to review ${reviewId}:`, replyErr.message);
      }
    }

    // Upsert into google_reviews table
    await pool.query(
      `INSERT INTO google_reviews 
       (review_id, reviewer_name, reviewer_photo_url, star_rating, comment, review_created_at, review_updated_at, reply_comment, reply_updated_at, is_replied, raw_payload, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW())
       ON CONFLICT (review_id) DO UPDATE SET
         reviewer_name = EXCLUDED.reviewer_name,
         reviewer_photo_url = EXCLUDED.reviewer_photo_url,
         star_rating = EXCLUDED.star_rating,
         comment = EXCLUDED.comment,
         reply_comment = EXCLUDED.reply_comment,
         reply_updated_at = EXCLUDED.reply_updated_at,
         is_replied = EXCLUDED.is_replied,
         updated_at = NOW()`,
      [
        reviewId,
        reviewerName,
        reviewerPhoto,
        starRating,
        comment,
        r.createTime ? new Date(r.createTime) : new Date(),
        r.updateTime ? new Date(r.updateTime) : new Date(),
        replyComment,
        replyUpdatedAt,
        isReplied,
        JSON.stringify(r)
      ]
    );

    // Sync high-rating reviews (>= 4 stars with comments) into website testimonials if not present
    if (starRating >= 4 && comment && comment.trim().length > 10) {
      const existingTestimonial = await pool.query(
        'SELECT id FROM testimonials WHERE name = $1 AND source = $2 LIMIT 1',
        [reviewerName, 'google']
      );
      if (existingTestimonial.rows.length === 0) {
        await pool.query(
          `INSERT INTO testimonials (name, role, text, rating, status, is_featured, source, created_at)
           VALUES ($1, $2, $3, $4, 'approved', false, 'google', NOW())`,
          [reviewerName, `${starRating}★ Google Reviewer`, comment.trim(), starRating]
        );
      }
    }

    processed++;
  }

  return {
    success: true,
    status: 'synced',
    totalFound: reviews.length,
    processed,
    repliedCount,
    timestamp: new Date().toISOString()
  };
}

module.exports = {
  getGoogleAccessToken,
  syncGoogleReviews,
  generateAiReviewReply
};
