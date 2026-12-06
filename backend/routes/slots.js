const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const authMiddleware = require('../middleware/auth');
const cache = require('../config/cache');
const { getActiveBookingBlockForDate, getAllActiveBookingBlocks } = require('../utils/bookingWindow');
const { getFlexibleStartOptions } = require('../utils/slotOverlap');

// Public endpoint: flexible :00 / :30 start-time options for custom durations (e.g. 1 hr, 1.5 hrs, 2 hrs)
router.get('/flexible-options', async (req, res) => {
  try {
    const { date, facility_type, turf_id, duration = '60', interval = '30', table_number = '1', exclude_booking_id = null } = req.query;
    if (!date) return res.status(400).json({ error: 'Date is required' });

    const activeBlock = await getActiveBookingBlockForDate(date);
    if (activeBlock) {
      return res.json({
        is_closed: true,
        is_range_blocked: true,
        reason: activeBlock.reason || 'Bookings are temporarily paused.',
        options: [],
      });
    }

    const closureCheck = await pool.query('SELECT reason FROM arena_closures WHERE date = $1 AND turf_id IS NULL', [date]);
    if (closureCheck.rows.length > 0) {
      return res.json({ is_closed: true, reason: closureCheck.rows[0].reason, options: [] });
    }

    let turfRes;
    if (turf_id) {
      turfRes = await pool.query('SELECT * FROM turfs WHERE id = $1 AND is_active = true LIMIT 1', [turf_id]);
    } else if (facility_type) {
      turfRes = await pool.query('SELECT * FROM turfs WHERE facility_type ILIKE $1 AND is_active = true LIMIT 1', [facility_type]);
    } else {
      return res.status(400).json({ error: 'facility_type or turf_id is required' });
    }

    if (turfRes.rows.length === 0) {
      return res.status(404).json({ error: 'Facility not found' });
    }
    const turf = turfRes.rows[0];

    const turfClosure = await pool.query('SELECT reason FROM arena_closures WHERE date = $1 AND turf_id = $2', [date, turf.id]);
    if (turfClosure.rows.length > 0) {
      return res.json({ is_closed: true, reason: turfClosure.rows[0].reason, options: [] });
    }

    const options = await getFlexibleStartOptions({
      turf,
      date,
      durationMinutes: Number(duration) || 60,
      intervalMinutes: Number(interval) || 30,
      tableNumber: Number(table_number) || 1,
      excludeBookingId: exclude_booking_id || null,
    });

    res.json({
      is_closed: false,
      turf_id: turf.id,
      facility_type: turf.facility_type,
      facility_name: turf.name,
      date,
      duration_minutes: Number(duration) || 60,
      options,
    });
  } catch (err) {
    console.error('Error fetching flexible slot options:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Public endpoint: active booking block ranges for frontend calendar/blocked screen
router.get('/booking-blocks', async (req, res) => {
  try {
    const blocks = await getAllActiveBookingBlocks();
    res.json(blocks);
  } catch (err) {
    console.error('Error fetching public booking blocks:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/', async (req, res) => {
  try {
    const { date, facility_type, turf_id } = req.query;
    if (!date) return res.status(400).json({ error: 'Date is required' });

    // Check admin-configured date-range / indefinite booking blocks before cache
    const activeBlock = await getActiveBookingBlockForDate(date);
    if (activeBlock) {
      return res.json({
        is_closed: true,
        is_range_blocked: true,
        from_date: activeBlock.from_date,
        end_date: activeBlock.end_date,
        reason: activeBlock.reason || 'Bookings are temporarily paused.',
        slots: []
      });
    }

    const cacheKey = `slots:${date}:${facility_type || 'all'}:${turf_id || 'all'}`;

    if (!cache.shouldBypass(req)) {
      const cached = await cache.get(cacheKey);
      if (cached) return res.json(cached);
    }

    // JIT: Auto-generate missing slots for ALL active turfs before fetching!
    // Check for global closure first
    const closureCheck = await pool.query('SELECT reason FROM arena_closures WHERE date = $1 AND turf_id IS NULL', [date]);
    if (closureCheck.rows.length > 0) {
      return res.json({ 
        is_closed: true, 
        reason: closureCheck.rows[0].reason,
        slots: [] 
      });
    }

    await pool.query('SELECT generate_daily_slots($1, id) FROM turfs WHERE is_active = true', [date]);

    let query = `
      SELECT s.*, 
        CASE 
          WHEN b.id IS NOT NULL THEN false 
          WHEN EXISTS (
            SELECT 1 FROM slots s2
            JOIN bookings b2 ON b2.slot_id = s2.id AND b2.status NOT IN ('cancelled', 'rejected')
            JOIN turfs t2 ON s2.turf_id = t2.id
            WHERE s2.date = s.date
            AND s2.id != s.id
            AND s2.start_time < s.end_time
            AND s2.end_time > s.start_time
            AND (
              (s2.turf_id = s.turf_id AND COALESCE(s2.table_number, 1) = COALESCE(s.table_number, 1))
              OR (t.physical_resource_id IS NOT NULL AND t2.physical_resource_id = t.physical_resource_id)
            )
          ) THEN false
          WHEN EXISTS (
            SELECT 1 FROM table_sessions ts 
            WHERE ts.turf_id = s.turf_id 
            AND ts.status = 'running'
            AND ts.table_number = s.table_number
            AND ts.start_time < (s.date + s.end_time)
          ) THEN false
          ELSE s.is_available 
        END as is_available,
        t.facility_type, t.name as facility_name, t.min_booking_amount, t.is_active as facility_is_active,
        u.name as user_name, u.phone, b.payment_status, b.payment_mode, b.remaining_amount, b.paid_amount, b.id as booking_id,
        CASE 
          WHEN b.id IS NOT NULL THEN true 
          WHEN EXISTS (
            SELECT 1 FROM slots s2
            JOIN bookings b2 ON b2.slot_id = s2.id AND b2.status NOT IN ('cancelled', 'rejected')
            JOIN turfs t2 ON s2.turf_id = t2.id
            WHERE s2.date = s.date
            AND s2.id != s.id
            AND s2.start_time < s.end_time
            AND s2.end_time > s.start_time
            AND (
              (s2.turf_id = s.turf_id AND COALESCE(s2.table_number, 1) = COALESCE(s.table_number, 1))
              OR (t.physical_resource_id IS NOT NULL AND t2.physical_resource_id = t.physical_resource_id)
            )
          ) THEN true
          WHEN EXISTS (
            SELECT 1 FROM table_sessions ts 
            WHERE ts.turf_id = s.turf_id 
            AND ts.status = 'running'
            AND ts.table_number = s.table_number
            AND ts.start_time < (s.date + s.end_time)
          ) THEN true
          ELSE false 
        END as is_booked,
        (
            SELECT t2.name || ' (' || TO_CHAR(s2.start_time, 'HH12:MI AM') || '–' || TO_CHAR(s2.end_time, 'HH12:MI AM') || ')'
            FROM slots s2
            JOIN bookings b2 ON b2.slot_id = s2.id AND b2.status NOT IN ('cancelled', 'rejected')
            JOIN turfs t2 ON s2.turf_id = t2.id
            WHERE s2.date = s.date
            AND s2.id != s.id
            AND s2.start_time < s.end_time
            AND s2.end_time > s.start_time
            AND (
              (s2.turf_id = s.turf_id AND COALESCE(s2.table_number, 1) = COALESCE(s.table_number, 1))
              OR (t.physical_resource_id IS NOT NULL AND t2.physical_resource_id = t.physical_resource_id)
            )
            LIMIT 1
        ) as shared_booking_facility
       FROM slots s
       JOIN turfs t ON s.turf_id = t.id
       LEFT JOIN bookings b ON b.slot_id = s.id AND b.status NOT IN ('cancelled', 'rejected')
       LEFT JOIN users u ON b.user_id = u.id
       WHERE s.date = $1
    `;
    const params = [date];
    
    if (req.query.all !== 'true') {
      query += ` AND t.is_active = true`;
    }
    if (facility_type) {
      params.push(facility_type);
      query += ` AND t.facility_type = $${params.length}`;
    }
    if (turf_id) {
      params.push(turf_id);
      query += ` AND s.turf_id = $${params.length}`;
    }
    
    query += ` ORDER BY s.start_time`;

    const result = await pool.query(query, params);
    await cache.set(cacheKey, result.rows, 60); // 60 sec
    res.json(result.rows);
  } catch (err) {
    console.error('Error fetching slots:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

router.patch('/:id/toggle', authMiddleware, async (req, res) => {
  try {
    const result = await pool.query(
      'UPDATE slots SET is_available = NOT is_available WHERE id = $1 RETURNING *',
      [req.params.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Slot not found' });

    await cache.delPattern('slots:*');

    req.app.get('io').emit('slot_updated');
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// Create custom slot
router.post('/', authMiddleware, async (req, res) => {
  try {
    const { turf_id, date, start_time, end_time, price, is_available } = req.body;
    const result = await pool.query(
      `INSERT INTO slots (turf_id, date, start_time, end_time, price, is_available) 
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [turf_id, date, start_time, end_time, price, is_available ?? true]
    );

    await cache.delPattern('slots:*');

    req.app.get('io').emit('slot_updated');
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Server error: ' + err.message });
  }
});

// Update slot details
router.patch('/:id', authMiddleware, async (req, res) => {
  try {
    const { start_time, end_time, price } = req.body;
    const result = await pool.query(
      `UPDATE slots SET start_time=$1, end_time=$2, price=$3 WHERE id=$4 RETURNING *`,
      [start_time, end_time, price, req.params.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Slot not found' });

    await cache.delPattern('slots:*');

    req.app.get('io').emit('slot_updated');
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Server error: ' + err.message });
  }
});

// Delete slot
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const result = await pool.query('DELETE FROM slots WHERE id = $1 RETURNING *', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Slot not found' });

    await cache.delPattern('slots:*');

    req.app.get('io').emit('slot_updated');
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Server error: ' + err.message });
  }
});

module.exports = router;
