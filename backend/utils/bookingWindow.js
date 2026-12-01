const pool = require('../config/db');

/**
 * Normalize a Date object or date string to YYYY-MM-DD in IST.
 */
function normalizeDateStr(dateInput) {
  if (!dateInput) return null;
  if (typeof dateInput === 'string') {
    const match = dateInput.trim().match(/^(\d{4}-\d{2}-\d{2})/);
    if (match) return match[1];
  }
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return null;
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

/**
 * Format YYYY-MM-DD to a readable date like "15 Dec 2026".
 */
function formatReadableDate(dateStr) {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/**
 * Returns the active booking block covering `dateInput`, or null if none.
 */
async function getActiveBookingBlockForDate(dateInput) {
  const dateStr = normalizeDateStr(dateInput);
  if (!dateStr) return null;

  try {
    const res = await pool.query(
      `SELECT id, from_date::text AS from_date, end_date::text AS end_date, reason, is_active
       FROM booking_blocks
       WHERE is_active = true
         AND from_date <= $1::date
         AND (end_date IS NULL OR end_date >= $1::date)
       ORDER BY created_at DESC, id DESC
       LIMIT 1`,
      [dateStr]
    );
    return res.rows[0] || null;
  } catch (err) {
    // Graceful fallback if table hasn't been created yet
    if (err.code === '42P01') return null;
    throw err;
  }
}

/**
 * Returns all currently active / upcoming booking blocks.
 */
async function getAllActiveBookingBlocks() {
  try {
    const res = await pool.query(
      `SELECT id, from_date::text AS from_date, end_date::text AS end_date, reason, is_active, created_at
       FROM booking_blocks
       WHERE is_active = true
         AND (end_date IS NULL OR end_date >= (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::date)
       ORDER BY from_date ASC, id ASC`
    );
    return res.rows;
  } catch (err) {
    if (err.code === '42P01') return [];
    throw err;
  }
}

/**
 * Build a clear user-facing error message for a blocked date.
 */
function formatBlockErrorMessage(block) {
  if (!block) return 'Bookings are currently blocked for this date.';
  const baseReason = block.reason?.trim() || 'Bookings are temporarily paused.';
  if (!block.end_date) {
    return `${baseReason} (Blocked indefinitely from ${formatReadableDate(block.from_date)})`;
  }
  return `${baseReason} (Blocked from ${formatReadableDate(block.from_date)} to ${formatReadableDate(block.end_date)})`;
}

module.exports = {
  normalizeDateStr,
  formatReadableDate,
  getActiveBookingBlockForDate,
  getAllActiveBookingBlocks,
  formatBlockErrorMessage,
};
