const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const authMiddleware = require('../middleware/auth');
const cache = require('../config/cache');
const { normalizeDateStr } = require('../utils/bookingWindow');

// GET /api/admin/closures - List upcoming closures
router.get('/', authMiddleware, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT id, date::text, reason, turf_id FROM arena_closures WHERE date >= CURRENT_DATE ORDER BY date ASC'
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /api/admin/closures - Create a closure
router.post('/', authMiddleware, async (req, res) => {
  try {
    const { date, reason, turf_id } = req.body;
    if (!date) return res.status(400).json({ error: 'Date is required' });

    // Validate date format
    if (isNaN(new Date(date).getTime())) {
      return res.status(400).json({ error: 'Invalid date format' });
    }

    // 1. Insert closure
    await pool.query(
      'INSERT INTO arena_closures (date, reason, turf_id) VALUES ($1, $2, $3) ON CONFLICT (date) DO UPDATE SET reason = $2, turf_id = $3',
      [date, reason || 'Arena closed for maintenance', turf_id || null]
    );

    // 2. Clear existing slots for that day (since they are now invalid)
    await pool.query('DELETE FROM slots WHERE date = $1', [date]);

    // 3. Clear cache
    await cache.delPattern('slots:*');

    req.app.get('io').emit('slot_updated');
    res.status(201).json({ message: 'Arena closed for the specified date' });
  } catch (err) {
    console.error('Closure error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// DELETE /api/admin/closures/:id - Re-open arena
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query('DELETE FROM arena_closures WHERE id = $1 RETURNING date', [id]);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Closure record not found' });
    }

    // Slots will be re-generated automatically by JIT logic when next requested
    await cache.delPattern('slots:*');
    req.app.get('io').emit('slot_updated');

    res.json({ message: 'Arena re-opened successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// ============================================
// BOOKING BLOCK RANGES (From -> End Date OR From -> Infinite)
// ============================================

// GET /api/admin/closures/blocks - List all booking block ranges
router.get('/blocks', authMiddleware, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, from_date::text AS from_date, end_date::text AS end_date, reason, is_active, created_at
       FROM booking_blocks
       ORDER BY is_active DESC, from_date ASC, id DESC`
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Error fetching booking blocks:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /api/admin/closures/blocks - Create a booking block range (or indefinite block)
router.post('/blocks', authMiddleware, async (req, res) => {
  try {
    const { from_date, end_date, is_infinite, reason } = req.body;
    const fromDateStr = normalizeDateStr(from_date);
    if (!fromDateStr) {
      return res.status(400).json({ error: 'Valid from_date (YYYY-MM-DD) is required' });
    }

    let endDateStr = null;
    if (!is_infinite && end_date) {
      endDateStr = normalizeDateStr(end_date);
      if (!endDateStr) {
        return res.status(400).json({ error: 'Invalid end_date format' });
      }
      if (endDateStr < fromDateStr) {
        return res.status(400).json({ error: 'End date cannot be earlier than from date' });
      }
    }

    const result = await pool.query(
      `INSERT INTO booking_blocks (from_date, end_date, reason, is_active)
       VALUES ($1::date, $2::date, $3, true)
       RETURNING id, from_date::text AS from_date, end_date::text AS end_date, reason, is_active, created_at`,
      [fromDateStr, endDateStr, (reason || '').trim() || 'Bookings are temporarily paused.']
    );

    await cache.delPattern('slots:*');
    req.app.get('io').emit('slot_updated');
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('Error creating booking block:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// PATCH /api/admin/closures/blocks/:id/toggle - Pause or resume a booking block
router.patch('/blocks/:id/toggle', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query(
      `UPDATE booking_blocks
       SET is_active = NOT is_active
       WHERE id = $1
       RETURNING id, from_date::text AS from_date, end_date::text AS end_date, reason, is_active, created_at`,
      [id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Booking block not found' });
    }

    await cache.delPattern('slots:*');
    req.app.get('io').emit('slot_updated');
    res.json(result.rows[0]);
  } catch (err) {
    console.error('Error toggling booking block:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// DELETE /api/admin/closures/blocks/:id - Delete a booking block
router.delete('/blocks/:id', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query('DELETE FROM booking_blocks WHERE id = $1 RETURNING id', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Booking block not found' });
    }

    await cache.delPattern('slots:*');
    req.app.get('io').emit('slot_updated');
    res.json({ message: 'Booking block removed successfully' });
  } catch (err) {
    console.error('Error deleting booking block:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
