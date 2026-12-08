const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const authMiddleware = require('../middleware/auth');
const cache = require('../config/cache');
const { bookingLimiter } = require('../middleware/rateLimiter');
const mailer = require('../utils/mailer');
const whatsappService = require('../services/whatsapp');
const notificationScheduler = require('../services/notificationScheduler');
const adminBookingService = require('../services/adminBookingService');
const bankSmsMatchingService = require('../services/bankSmsMatchingService');
const loyaltyService = require('../services/loyaltyService');
const couponService = require('../services/couponService');
const { normalizeTo10Digits, formatTime12h, getAdminNotificationPhones } = require('../utils/phone');
const { getActiveBookingBlockForDate, formatBlockErrorMessage } = require('../utils/bookingWindow');
const { findOrCreateBookableSlot, timeToMinutes, hasAdjacentSameUserBooking, getExtraHourDiscountAmount } = require('../utils/slotOverlap');

router.post('/', bookingLimiter, async (req, res) => {
  try {
    const {
      name,
      phone,
      slot_id: rawSlotId,
      turf_id,
      date: customDate,
      start_time: customStartTime,
      end_time: customEndTime,
      table_number: customTableNumber = 1,
      paid_amount = 0,
      payment_method,
      coupon_code,
      custom_discount = 0,
    } = req.body;
    const is_manual = req.body.is_manual || req.body.isManual;
    const hasCustomRange = Boolean(!rawSlotId && turf_id && customDate && customStartTime && customEndTime);
    if (!name || !phone || (!rawSlotId && !hasCustomRange)) {
      return res.status(400).json({ error: 'Name, phone, and either slot_id or custom range (turf_id, date, start_time, end_time) required' });
    }

    let slot_id = rawSlotId;
    if (hasCustomRange) {
      const resolved = await findOrCreateBookableSlot(pool, {
        turfId: turf_id,
        date: customDate,
        startTime: customStartTime,
        endTime: customEndTime,
        tableNumber: customTableNumber,
        isManual: !!is_manual,
      });
      if (resolved.error) {
        return res.status(resolved.status || 400).json({ error: resolved.error });
      }
      slot_id = resolved.slot.id;
    }

    // Check availability
    const slotResult = await pool.query(`
      SELECT s.*, COALESCE(t.name, t.facility_type, 'Arena Turf') as turf_name 
      FROM slots s 
      JOIN turfs t ON s.turf_id = t.id 
      WHERE s.id = $1 AND s.is_available = true
    `, [slot_id]);
    if (slotResult.rows.length === 0) return res.status(400).json({ error: 'Slot not available' });

    // Ensure slot doesn't overlap any active booking (same turf/table or shared physical resource)
    const activeBookingResult = await pool.query(`
      SELECT b.id FROM bookings b
      JOIN slots s_check ON b.slot_id = s_check.id
      JOIN turfs t_check ON s_check.turf_id = t_check.id
      JOIN slots s_orig ON s_orig.id = $1
      JOIN turfs t_orig ON s_orig.turf_id = t_orig.id
      WHERE b.status NOT IN ('cancelled', 'rejected')
      AND s_check.date = s_orig.date
      AND s_check.start_time < s_orig.end_time
      AND s_check.end_time > s_orig.start_time
      AND (
        (s_check.turf_id = s_orig.turf_id AND COALESCE(s_check.table_number, 1) = COALESCE(s_orig.table_number, 1))
        OR (t_orig.physical_resource_id IS NOT NULL AND t_orig.physical_resource_id = t_check.physical_resource_id)
      )
    `, [slot_id]);
    if (activeBookingResult.rows.length > 0) return res.status(400).json({ error: 'This time slot overlaps with an existing booking on this physical turf' });

    // Ensure slot is not blocked by an active tournament (unless admin manual booking)
    if (!is_manual) {
      const tournamentCheck = await pool.query(`
        SELECT t.name, t.is_full_day, t.daily_start_time, t.daily_end_time 
        FROM tournaments t
        JOIN turfs orig_turf ON orig_turf.id = (SELECT turf_id FROM slots WHERE id = $1)
        WHERE t.is_active = true
          AND (
            LOWER(t.sport_type) = LOWER(orig_turf.facility_type)
            OR (orig_turf.physical_resource_id IS NOT NULL AND EXISTS (
              SELECT 1 FROM turfs shared_t 
              WHERE shared_t.physical_resource_id = orig_turf.physical_resource_id 
              AND LOWER(shared_t.facility_type) = LOWER(t.sport_type)
            ))
          )
          AND (SELECT date FROM slots WHERE id = $1) >= t.start_date::date
          AND (SELECT date FROM slots WHERE id = $1) <= t.end_date::date
      `, [slot_id]);

      if (tournamentCheck.rows.length > 0) {
        const tMatch = tournamentCheck.rows[0];
        const slotRow = slotResult.rows[0];
        const isFullDay = tMatch.is_full_day;
        const dStart = (tMatch.daily_start_time || '18:00').slice(0, 5);
        const dEnd = (tMatch.daily_end_time || '23:00').slice(0, 5);
        const sStart = slotRow.start_time.slice(0, 5);
        const sEnd = slotRow.end_time.slice(0, 5);

        let isBlocked = false;
        if (isFullDay) {
          isBlocked = true;
        } else if (dStart <= dEnd) {
          isBlocked = sStart < dEnd && sEnd > dStart;
        } else {
          isBlocked = sStart >= dStart || sEnd <= dEnd;
        }

        if (isBlocked) {
          return res.status(400).json({ error: `This slot is reserved for ${tMatch.name}` });
        }
      }
    }

    const slot = slotResult.rows[0];

    // Ensure slot is not in the past
    const todayIST = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const nowIST = new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour12: false });
    const slotDateStr = typeof slot.date === 'string'
      ? slot.date.substring(0, 10)
      : new Date(slot.date).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

    if (slotDateStr < todayIST || (slotDateStr === todayIST && slot.start_time <= nowIST)) {
      return res.status(400).json({ error: 'Cannot book a time slot that has already passed' });
    }

    // Ensure slot is not blocked by a tournament
    const turfResult = await pool.query('SELECT facility_type FROM turfs WHERE id = $1', [slot.turf_id]);
    const facilityType = turfResult.rows[0].facility_type;

    const overlayTournament = await pool.query(`
      SELECT trn.id FROM tournaments trn
      JOIN turfs tf_orig ON tf_orig.id = $1
      WHERE trn.is_active = true 
      AND (
        trn.sport_type ILIKE tf_orig.facility_type
        OR EXISTS (
          SELECT 1 FROM turfs tf_shared 
          WHERE tf_shared.physical_resource_id = tf_orig.physical_resource_id
          AND tf_shared.facility_type ILIKE trn.sport_type
          AND tf_orig.physical_resource_id IS NOT NULL
        )
      )
      AND trn.start_date::DATE <= $2::DATE 
      AND trn.end_date::DATE >= $2::DATE
    `, [slot.turf_id, slot.date]);
    if (overlayTournament.rows.length > 0) return res.status(400).json({ error: 'This turf is currently reserved for a tournament event' });

    // Ensure date is not in arena_closures
    const arenaClosure = await pool.query(
      'SELECT reason FROM arena_closures WHERE date = $1 AND (turf_id IS NULL OR turf_id = $2)',
      [slot.date, slot.turf_id]
    );
    if (arenaClosure.rows.length > 0) {
      return res.status(400).json({ 
        error: `Arena is closed on this date for: ${arenaClosure.rows[0].reason}` 
      });
    }

    // Ensure date is not in admin booking_blocks (blocks both public & admin manual bookings)
    const activeBlock = await getActiveBookingBlockForDate(slotDateStr);
    if (activeBlock) {
      return res.status(400).json({
        error: formatBlockErrorMessage(activeBlock)
      });
    }


    // Create or find user - standardized 10-digit number
    const phone10 = normalizeTo10Digits(phone);
    let userResult = await pool.query('SELECT * FROM users WHERE phone = $1', [phone10]);
    let userId;
    if (userResult.rows.length === 0) {
      const newUser = await pool.query('INSERT INTO users (name, phone, role) VALUES ($1, $2, $3) RETURNING id', [name, phone10, 'user']);
      userId = newUser.rows[0].id;
    } else {
      userId = userResult.rows[0].id;
    }

    let totalAmount = Number(slot.price) || 800;
    const slotDurationMins = Math.max(60, timeToMinutes(slot.end_time) - timeToMinutes(slot.start_time));
    const slotCount = Math.max(1, Math.floor(slotDurationMins / 60));

    // Continuous back-to-back extension discount (₹100 off if same user already has an adjacent active booking)
    const extraHourDiscount = await getExtraHourDiscountAmount();
    const hasAdjacent = await hasAdjacentSameUserBooking(pool, {
      userId,
      customerPhone: phone10,
      turfId: slot.turf_id,
      date: slotDateStr,
      startTime: slot.start_time,
      endTime: slot.end_time,
      tableNumber: slot.table_number || 1,
    });
    if (hasAdjacent && slotDurationMins >= 60) {
      totalAmount = Math.max(0, totalAmount - extraHourDiscount);
    }
    const multiHourDiscount =
      (Math.floor(Math.max(0, slotDurationMins - 60) / 60) * extraHourDiscount) +
      (hasAdjacent && slotDurationMins >= 60 ? extraHourDiscount : 0);

    // Validate optional coupon code (Admin manual booking or API booking)
    let appliedCoupon = null;
    let couponDiscount = 0;
    if (coupon_code && typeof coupon_code === 'string' && coupon_code.trim()) {
      const couponValidation = await couponService.validateCouponCode({
        code: coupon_code,
        phone: phone10,
        amount: totalAmount,
        slotCount,
      });
      if (!couponValidation.valid) {
        return res.status(400).json({ error: couponValidation.error || 'Invalid coupon code' });
      }
      appliedCoupon = couponValidation.coupon;
      couponDiscount = Number(couponValidation.discount_amount) || 0;
    }

    // Optional Admin Custom Discount (only allowed with valid admin/staff Bearer token)
    let customDiscountNum = 0;
    const rawCustomDiscount = Math.max(0, Math.round(Number(custom_discount) || 0));
    if (rawCustomDiscount > 0 && is_manual && req.headers.authorization?.startsWith('Bearer ')) {
      try {
        const jwt = require('jsonwebtoken');
        const decoded = jwt.verify(req.headers.authorization.split(' ')[1], process.env.JWT_SECRET);
        if (decoded && (decoded.role === 'admin' || decoded.role === 'staff')) {
          customDiscountNum = rawCustomDiscount;
        }
      } catch {}
    }

    const totalDiscount = Math.min(totalAmount, couponDiscount + customDiscountNum);
    const finalTotal = Math.max(0, totalAmount - totalDiscount);
    const paidAmountNum = Number(paid_amount) || 0;
    const remainingAmount = Math.max(0, finalTotal - paidAmountNum);
    const paymentStatus = (paidAmountNum >= finalTotal || (paidAmountNum > 0 && remainingAmount === 0)) ? 'paid' : 'pending';
    const bookingStatus = (paidAmountNum > 0 || is_manual) ? 'confirmed' : 'pending'; // Manual/Admin bookings are confirmed securely
    const effectivePaymentMode = payment_method || (paidAmountNum > 0 ? 'cash' : 'pay_at_turf');

    // Create booking
    const booking = await pool.query(
      `INSERT INTO bookings (user_id, slot_id, status, payment_status, paid_amount, remaining_amount, is_manual, payment_mode, coupon_code, discount_amount, custom_discount) 
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING *`,
      [
        userId, slot_id, bookingStatus, paymentStatus, paidAmountNum, remainingAmount,
        !!is_manual, effectivePaymentMode, appliedCoupon ? appliedCoupon.code : null, totalDiscount, customDiscountNum
      ]
    );

    // Record coupon redemption if applied
    if (appliedCoupon && phone10) {
      await couponService.recordRedemptionInTransaction(pool, {
        couponId: appliedCoupon.id,
        bookingId: booking.rows[0].id,
        phone: phone10,
        discountAmount: couponDiscount,
        finalPaidAmount: finalTotal,
      });
    }

    // Create payment record ONLY if paid_amount > 0 (Manual/Admin flow)
    if (paidAmountNum > 0) {
      await pool.query(
        `INSERT INTO payments (booking_id, amount, method) VALUES ($1, $2, $3)`,
        [booking.rows[0].id, paidAmountNum, effectivePaymentMode] 
      );
    }

    // Invalidate related caches
    await cache.delPattern('bookings:*');
    await cache.delPattern('slots:*');
    await cache.del('admin:stats');
    await cache.del('analytics:dashboard');

    if (bookingStatus === 'confirmed') {
      // 1. Schedule Automated 2-Hour Reminder & Post-Match Feedback Survey
      notificationScheduler.scheduleBookingNotifications({
        id: booking.rows[0].id,
        customer_phone: phone10,
        customer_name: name,
        turf_name: slot.turf_name || 'Arena Turf',
        date: slot.date,
        start_time: slot.start_time,
        end_time: slot.end_time,
      });

      // 2. Dispatch Official WhatsApp Confirmation Ticket with Gate Entry Pass QR Code
      const slotTimeLabel = `${formatTime12h(slot.start_time)} – ${formatTime12h(slot.end_time)}`;
      whatsappService.sendBookingConfirmationTicket({
        phone: phone10,
        bookingId: booking.rows[0].id,
        customerName: name,
        turfName: slot.turf_name || 'Arena Turf',
        date: slotDateStr,
        slots: [slotTimeLabel],
        totalAmount: finalTotal,
        paidAmount: paidAmountNum,
        remainingAmount: remainingAmount,
        paymentMethod: effectivePaymentMode,
        couponCode: appliedCoupon ? appliedCoupon.code : null,
        discountAmount: totalDiscount,
        multiHourDiscount,
        qrToken: booking.rows[0].qr_token,
      }).catch(err => console.error('[MANUAL BOOKING WHATSAPP CONFIRM ERROR]', err.message));

      // 3. Send Email Confirmation if customer email was provided
      if (req.body.email && req.body.email.includes('@')) {
        mailer.sendBookingConfirmed({
          email: req.body.email.trim(),
          name: name,
          bookingId: booking.rows[0].id.substring(0, 8).toUpperCase(),
          turfName: slot.turf_name || 'Arena Turf',
          date: slotDateStr,
          slots: [slotTimeLabel],
          totalAmount: finalTotal,
          qrToken: booking.rows[0].qr_token,
        }).catch(err => console.error('[MANUAL BOOKING MAILER ERROR]', err.message));
      }

      // 4. Loyalty points accrual (Trimurti Coins & Milestone Check)
      try {
        await loyaltyService.accrueCoinsForBooking({
          bookingId: booking.rows[0].id,
          io: req.app.get('io'),
        });
      } catch (loyaltyErr) {
        console.error('[LOYALTY ACCRUAL ERROR on manual booking]', loyaltyErr.message);
      }
    }

    req.app.get('io').emit('booking_updated');
    res.status(201).json({ booking: booking.rows[0], amount: slot.price || 800 });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// Calendar: fetch bookings within a date range
router.get('/calendar', authMiddleware, async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    if (!startDate || !endDate) return res.status(400).json({ error: 'startDate and endDate are required' });

    const cacheKey = `bookings:calendar:${startDate}:${endDate}`;
    if (!cache.shouldBypass(req)) {
      const cached = await cache.get(cacheKey);
      if (cached) return res.json(cached);
    }

    const result = await pool.query(`
      SELECT b.id, b.status, b.payment_status, b.paid_amount, b.remaining_amount,
        u.name as customer_name, u.phone,
        s.date, s.start_time, s.end_time, s.price as total_amount,
        t.facility_type, t.name as facility_name
      FROM bookings b
      JOIN users u ON u.id = b.user_id
      JOIN slots s ON s.id = b.slot_id
      JOIN turfs t ON t.id = s.turf_id
      WHERE s.date BETWEEN $1 AND $2
      ORDER BY s.date ASC, s.start_time ASC
    `, [startDate, endDate]);

    await cache.set(cacheKey, result.rows, 30);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Server error: ' + err.message });
  }
});

router.get('/', authMiddleware, async (req, res) => {
  try {
    const { date, status, limit, upcoming } = req.query;
    const cacheKey = `bookings:list:${date || 'all'}:${status || 'all'}:${limit || 'none'}`;

    if (!cache.shouldBypass(req)) {
      const cached = await cache.get(cacheKey);
      if (cached) return res.json(cached);
    }

    let query = `
      SELECT b.*, u.name as customer_name, u.phone,
        s.date, s.start_time, s.end_time, s.price as total_amount,
        p.amount as last_payment_amount, p.method as payment_method,
        t.facility_type, t.name as facility_name
      FROM bookings b
      JOIN users u ON u.id = b.user_id
      JOIN slots s ON s.id = b.slot_id
      JOIN turfs t ON t.id = s.turf_id
      LEFT JOIN payments p ON p.booking_id = b.id AND p.id = (SELECT id FROM payments WHERE booking_id = b.id ORDER BY created_at DESC LIMIT 1)
      WHERE 1=1
    `;
    const params = [];
    if (date) { params.push(date); query += ` AND s.date = $${params.length}`; }
    if (status) { params.push(status); query += ` AND b.status = $${params.length}`; }
    if (upcoming === 'true') {
      const nowIST = new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour12: false });
      const todayIST = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
      params.push(todayIST);
      params.push(nowIST);
      query += ` AND b.status = 'confirmed' AND (s.date > $${params.length - 1} OR (s.date = $${params.length - 1} AND s.end_time > $${params.length}))`;
    }
    
    query += upcoming === 'true' ? ' ORDER BY s.date ASC, s.start_time ASC' : ' ORDER BY b.created_at DESC';

    if (limit) {
      params.push(limit);
      query += ` LIMIT $${params.length}`;
    }

    const result = await pool.query(query, params);
    await cache.set(cacheKey, result.rows, 60); // 60 sec
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

router.patch('/:id/pay', authMiddleware, async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { id } = req.params;
    const { payment_mode, amount } = req.body; // amount is optional, defaults to entire remaining

    const bookingResult = await client.query('SELECT b.*, s.price FROM bookings b JOIN slots s ON s.id = b.slot_id WHERE b.id = $1', [id]);
    if (bookingResult.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Booking not found' });
    }

    const booking = bookingResult.rows[0];
    const netTotal = Math.max(0, Number(booking.price) - Number(booking.discount_amount || 0));
    const payAmount = amount !== undefined && amount !== null ? Number(amount) : Number(booking.remaining_amount);
    const newPaidAmount = Number(booking.paid_amount) + payAmount;
    const newRemainingAmount = Math.max(0, netTotal - newPaidAmount);
    const newPaymentStatus = newRemainingAmount === 0 ? 'paid' : 'pending';

    const updated = await client.query(
      `UPDATE bookings 
       SET payment_status = $1, paid_amount = $2, remaining_amount = $3, payment_mode = $4, status = 'confirmed'
       WHERE id = $5 RETURNING *`,
      [newPaymentStatus, newPaidAmount, newRemainingAmount, payment_mode || 'cash', id]
    );

    // Record the payment
    await client.query(
      `INSERT INTO payments (booking_id, amount, method) VALUES ($1, $2, $3)`,
      [id, payAmount, payment_mode || 'cash']
    );

    await client.query('COMMIT');

    await cache.delPattern('bookings:*');
    await cache.del('admin:stats');
    req.app.get('io').emit('booking_updated');

    res.json(updated.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: 'Server error' });
  } finally {
    client.release();
  }
});

// Public: Cancel a pending booking (called when user aborts Razorpay)
// Public: Get bookings by phone number (categorized)
router.get('/my-bookings/:phone', async (req, res) => {
  try {
    const { phone } = req.params;
    const phone10 = normalizeTo10Digits(phone);
    const result = await pool.query(`
      SELECT b.id, b.status, b.payment_status, b.paid_amount, b.remaining_amount,
        b.qr_token, b.coupon_code, b.discount_amount,
        s.date, s.start_time, s.end_time, s.price as total_amount, s.table_number,
        t.facility_type, t.name as facility_name, t.image_url as facility_image
      FROM bookings b
      JOIN users u ON u.id = b.user_id
      JOIN slots s ON s.id = b.slot_id
      JOIN turfs t ON t.id = s.turf_id
      WHERE u.phone = $1
      ORDER BY s.date DESC, s.start_time DESC
    `, [phone10]);

    const bookings = result.rows;
    const now = new Date();
    
    // Categorize into active and history
    const active = [];
    const history = [];

    bookings.forEach(b => {
      // Combine date and time for comparison
      const slotEnd = new Date(b.date);
      const [hours, minutes] = b.end_time.split(':');
      slotEnd.setHours(parseInt(hours), parseInt(minutes), 0);

      if (slotEnd > now && b.status !== 'cancelled') {
        active.push(b);
      } else {
        history.push(b);
      }
    });

    res.json({ active, history });
  } catch (err) {
    res.status(500).json({ error: 'Server error: ' + err.message });
  }
});

// Public: Get live booking status for customer pending verification screen
router.get('/status/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(id)) {
      return res.status(400).json({ error: 'Invalid booking ID format' });
    }

    const result = await pool.query(`
      SELECT b.id, b.status, b.payment_status, b.paid_amount, b.remaining_amount, b.utr_number, b.qr_token,
             s.date, s.start_time, s.end_time, s.price as total_amount,
             u.name as customer_name, u.phone,
             t.facility_type, t.name as facility_name
      FROM bookings b
      JOIN users u ON u.id = b.user_id
      JOIN slots s ON s.id = b.slot_id
      JOIN turfs t ON t.id = s.turf_id
      WHERE b.id = $1
    `, [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Booking not found' });
    }

    res.json({ success: true, booking: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch booking status: ' + err.message });
  }
});

// Staff: Verify QR Token (Publicly accessible but returns limited info, Staff uses it to get ID)
router.get('/verify-qr/:token', async (req, res) => {
  try {
    const { token } = req.params;

    // Validate UUID format before querying to avoid "invalid syntax for type uuid" error
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(token)) {
      return res.status(400).json({ error: 'Invalid or Malformed QR Token' });
    }

    const result = await pool.query(`
      SELECT b.id, b.status, b.payment_status, b.paid_amount, b.remaining_amount, b.checked_in_at,
        s.date, s.start_time, s.end_time, s.price as total_amount, s.table_number,
        u.name as customer_name, u.phone,
        t.facility_type, t.name as facility_name
      FROM bookings b
      JOIN users u ON u.id = b.user_id
      JOIN slots s ON s.id = b.slot_id
      JOIN turfs t ON t.id = s.turf_id
      WHERE b.qr_token = $1
    `, [token]);

    if (result.rows.length === 0) return res.status(404).json({ error: 'Invalid QR Token' });
    
    const b = result.rows[0];
    const now = new Date();
    
    // Convert b.date and times to absolute UTC timestamps using Arena (+05:30) offset
    const datePart = b.date instanceof Date ? b.date.toISOString().split('T')[0] : b.date;
    
    // PostgreSQL TIME values may come as "HH:mm:ss" or "HH:mm" — normalize to HH:mm
    const normalizeTime = (t) => {
      const str = String(t);
      const parts = str.split(':');
      return `${parts[0].padStart(2, '0')}:${parts[1].padStart(2, '0')}`;
    };
    
    const startTimeStr = normalizeTime(b.start_time);
    const endTimeStr = normalizeTime(b.end_time);
    
    const slotStart = new Date(`${datePart}T${startTimeStr}:00+05:30`);
    const slotEnd = new Date(`${datePart}T${endTimeStr}:00+05:30`);

    console.log(`[QR Debug] now=${now.toISOString()}, slotStart=${slotStart.toISOString()}, slotEnd=${slotEnd.toISOString()}, rawStart=${b.start_time}, rawEnd=${b.end_time}`);

    const isExpired = now > slotEnd;
    const isFuture = now < slotStart;
    const isActive = now >= slotStart && now <= slotEnd;
    const isPaymentConfirmed = b.status === 'confirmed' && (b.payment_status === 'paid' || b.payment_status === 'completed');
    const canCheckIn = isActive && !b.checked_in_at && isPaymentConfirmed;

    res.json({ 
      booking: b, 
      timing: { isExpired, isFuture, isActive },
      isPaymentConfirmed,
      canCheckIn
    });
  } catch (err) {
    res.status(500).json({ error: 'Verification failed: ' + err.message });
  }
});

// Staff: Mark as Checked-In (Requires status to be confirmed)
router.patch('/:id/check-in', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query(
      "UPDATE bookings SET checked_in_at = NOW() WHERE id = $1 AND checked_in_at IS NULL AND status = 'confirmed' RETURNING *",
      [id]
    );
    if (result.rows.length === 0) return res.status(400).json({ error: 'Cannot check in: Booking is not confirmed or already checked in' });
    
    req.app.get('io').emit('booking_updated');
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Check-in failed' });
  }
});

// Analytics: Get Live Presence
router.get('/live-presence', authMiddleware, async (req, res) => {
  try {
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const nowIST = new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour12: false });

    const result = await pool.query(`
      SELECT b.id, b.checked_in_at, u.phone as customer_phone, u.name as customer_name, t.name as facility_name,
             s.start_time, s.end_time, s.table_number
      FROM bookings b
      JOIN users u ON u.id = b.user_id
      JOIN slots s ON s.id = b.slot_id
      JOIN turfs t ON t.id = s.turf_id
      WHERE s.date = $1
      AND b.status NOT IN ('cancelled', 'rejected')
      AND t.is_active = true
      ORDER BY s.start_time
    `, [today]);

    const allBookings = result.rows;
    const finalPresences = [];
    const processedKeys = new Set();

    for (const b of allBookings) {
      const isCurrentlyInside = b.checked_in_at !== null && b.end_time > nowIST;
      const isExpectedToday = b.checked_in_at === null && b.end_time >= nowIST;

      if (isCurrentlyInside || isExpectedToday) {
        const traceKey = `${b.customer_phone}-${b.facility_name}-${b.table_number}`;
        if (processedKeys.has(traceKey)) continue;

        let tracingEndTime = b.end_time;
        let nextSegment = allBookings.find(next => next.start_time === tracingEndTime && next.customer_phone === b.customer_phone && next.facility_name === b.facility_name);
        while (nextSegment) {
          tracingEndTime = nextSegment.end_time;
          nextSegment = allBookings.find(next => next.start_time === tracingEndTime && next.customer_phone === b.customer_phone && next.facility_name === b.facility_name);
        }

        finalPresences.push({
          ...b,
          end_time: tracingEndTime
        });
        processedKeys.add(traceKey);
      }
    }

    res.json(finalPresences);
  } catch (err) {
    res.status(500).json({ error: 'Presence fetch failed' });
  }
});

// Staff: Extend a booking by one slot (if available)
router.post('/:id/extend', authMiddleware, async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { id } = req.params;

    // 1. Get original booking and slot details
    const orig = await client.query(`
      SELECT b.*, s.date, s.end_time, s.turf_id, s.table_number, u.name, u.phone
      FROM bookings b
      JOIN slots s ON s.id = b.slot_id
      JOIN users u ON u.id = b.user_id
      WHERE b.id = $1
    `, [id]);

    if (orig.rows.length === 0) return res.status(404).json({ error: 'Original booking not found' });
    const bOrig = orig.rows[0];

    // 2. Find the next slot (same date, same turf, start_time = current end_time)
    const nextSlot = await client.query(`
      SELECT * FROM slots 
      WHERE turf_id = $1 
      AND date = $2 
      AND start_time = $3 
      AND is_available = true
      LIMIT 1
    `, [bOrig.turf_id, bOrig.date, bOrig.end_time]);

    if (nextSlot.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'No consecutive slots available for extension' });
    }

    const sNext = nextSlot.rows[0];

    // 3. Create the extension booking
    const newBooking = await client.query(
      `INSERT INTO bookings (user_id, slot_id, status, payment_status, paid_amount, remaining_amount, extension_from_id) 
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [bOrig.user_id, sNext.id, 'confirmed', 'pending', 0, sNext.price, id]
    );

    await client.query('COMMIT');
    await cache.delPattern('bookings:*');
    await cache.delPattern('slots:*');
    req.app.get('io').emit('booking_updated');

    res.json({ message: 'Booking extended successfully', booking: newBooking.rows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: 'Extension failed: ' + err.message });
  } finally {
    client.release();
  }
});

router.patch('/:id/cancel-pending', async (req, res) => {
  try {
    const { id } = req.params;
    // Delete booking entirely if it was pending
    const result = await pool.query(
      `DELETE FROM bookings WHERE id = $1 AND status = 'pending' RETURNING *`,
      [id]
    );
    
    if (result.rows.length === 0) {
      return res.status(400).json({ error: 'Booking cannot be cancelled (not found or already processed)' });
    }

    await cache.delPattern('bookings:*');
    await cache.delPattern('slots:*');
    req.app.get('io').emit('booking_updated');
    
    res.json({ success: true, message: 'Pending booking cancelled' });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// PATCH /api/bookings/:id - Admin edit/reschedule booking slot & optionally apply a coupon
router.patch('/:id', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const {
      turf_id,
      facility_type,
      date: newDate,
      start_time: newStartTime,
      end_time: newEndTime,
      table_number = 1,
      coupon_code,
      custom_discount,
      notify_whatsapp = false,
    } = req.body || {};

    const existingRes = await pool.query(`
      SELECT b.*,
             u.id as customer_user_id, u.name as customer_name, u.phone as customer_phone,
             s.turf_id as old_turf_id, s.date as old_date, s.start_time as old_start_time,
             s.end_time as old_end_time, s.price as old_price, s.table_number as old_table_number,
             t.facility_type as old_facility_type, t.physical_resource_id as old_physical_resource_id,
             COALESCE(t.name, t.facility_type, 'Arena Turf') as old_turf_name
      FROM bookings b
      JOIN users u ON b.user_id = u.id
      JOIN slots s ON b.slot_id = s.id
      JOIN turfs t ON s.turf_id = t.id
      WHERE b.id = $1
    `, [id]);

    if (existingRes.rows.length === 0) {
      return res.status(404).json({ error: 'Booking not found' });
    }

    const existing = existingRes.rows[0];
    if (existing.status === 'cancelled' || existing.status === 'rejected') {
      return res.status(400).json({ error: 'Cannot edit a cancelled or rejected booking' });
    }

    let targetSlotId = existing.slot_id;
    let targetSlot = {
      id: existing.slot_id,
      turf_id: existing.old_turf_id,
      date: existing.old_date,
      start_time: existing.old_start_time,
      end_time: existing.old_end_time,
      price: existing.old_price,
      table_number: existing.old_table_number || 1,
      turf_name: existing.old_turf_name,
      physical_resource_id: existing.old_physical_resource_id,
    };

    const wantsSlotChange = Boolean(newDate && newStartTime && newEndTime);
    if (wantsSlotChange) {
      let resolvedTurfId = turf_id;
      if (!resolvedTurfId && facility_type) {
        const tRes = await pool.query(
          'SELECT id FROM turfs WHERE facility_type ILIKE $1 AND is_active = true LIMIT 1',
          [facility_type]
        );
        if (tRes.rows.length === 0) {
          return res.status(404).json({ error: `Facility "${facility_type}" not found` });
        }
        resolvedTurfId = tRes.rows[0].id;
      }
      if (!resolvedTurfId) resolvedTurfId = existing.old_turf_id;

      const resolved = await findOrCreateBookableSlot(pool, {
        turfId: resolvedTurfId,
        date: newDate,
        startTime: newStartTime,
        endTime: newEndTime,
        tableNumber: Number(table_number) || 1,
        isManual: true,
        excludeBookingId: id,
      });

      if (resolved.error) {
        return res.status(resolved.status || 400).json({ error: resolved.error });
      }

      targetSlotId = resolved.slot.id;
      targetSlot = {
        ...resolved.slot,
        turf_name: resolved.turf?.name || resolved.slot.turf_name || 'Arena Turf',
        physical_resource_id: resolved.turf?.physical_resource_id || null,
      };
    }

    const slotDateStr = typeof targetSlot.date === 'string'
      ? targetSlot.date.substring(0, 10)
      : new Date(targetSlot.date).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

    const slotDurationMins = Math.max(60, timeToMinutes(targetSlot.end_time) - timeToMinutes(targetSlot.start_time));
    const slotCount = Math.max(1, Math.floor(slotDurationMins / 60));
    const extraHourDiscount = await getExtraHourDiscountAmount();

    const phone10 = normalizeTo10Digits(existing.customer_phone);
    const hasAdjacent = await hasAdjacentSameUserBooking(pool, {
      userId: existing.customer_user_id,
      customerPhone: phone10,
      turfId: targetSlot.turf_id,
      physicalResourceId: targetSlot.physical_resource_id || null,
      date: slotDateStr,
      startTime: targetSlot.start_time,
      endTime: targetSlot.end_time,
      tableNumber: targetSlot.table_number || 1,
      excludeBookingId: id,
    });

    let newBaseAmount = Number(targetSlot.price) || 800;
    if (hasAdjacent && slotDurationMins >= 60) {
      newBaseAmount = Math.max(0, newBaseAmount - extraHourDiscount);
    }

    const multiHourDiscount =
      (Math.floor(Math.max(0, slotDurationMins - 60) / 60) * extraHourDiscount) +
      (hasAdjacent && slotDurationMins >= 60 ? extraHourDiscount : 0);

    let appliedCouponCode = existing.coupon_code || null;
    let couponDiscountPortion = existing.coupon_code
      ? Math.max(0, Number(existing.discount_amount || 0) - Number(existing.custom_discount || 0))
      : 0;
    let customDiscountPortion = custom_discount !== undefined
      ? Math.max(0, Math.round(Number(custom_discount) || 0))
      : Number(existing.custom_discount || 0);
    let newlyAppliedCoupon = null;

    if (!existing.coupon_code && coupon_code && typeof coupon_code === 'string' && coupon_code.trim()) {
      const couponValidation = await couponService.validateCouponCode({
        code: coupon_code,
        phone: phone10,
        amount: newBaseAmount,
        slotCount,
      });
      if (!couponValidation.valid) {
        return res.status(400).json({ error: couponValidation.error || 'Invalid coupon code' });
      }
      newlyAppliedCoupon = couponValidation.coupon;
      appliedCouponCode = couponValidation.coupon.code;
      couponDiscountPortion = Number(couponValidation.discount_amount) || 0;
    }

    const appliedDiscount = Math.min(newBaseAmount, couponDiscountPortion + customDiscountPortion);
    const finalTotal = Math.max(0, newBaseAmount - appliedDiscount);
    const paidAmountNum = Number(existing.paid_amount || 0);
    const newRemaining = Math.max(0, finalTotal - paidAmountNum);
    const newPaymentStatus = newRemaining === 0 ? 'paid' : 'pending';

    const updatedRes = await pool.query(
      `UPDATE bookings
       SET slot_id = $1,
           remaining_amount = $2,
           payment_status = $3,
           coupon_code = $4,
           discount_amount = $5,
           custom_discount = $6
       WHERE id = $7
       RETURNING *`,
      [targetSlotId, newRemaining, newPaymentStatus, appliedCouponCode, appliedDiscount, customDiscountPortion, id]
    );

    if (newlyAppliedCoupon && phone10) {
      await couponService.recordRedemptionInTransaction(pool, {
        couponId: newlyAppliedCoupon.id,
        bookingId: id,
        phone: phone10,
        discountAmount: couponDiscountPortion,
      });
    }

    await cache.delPattern('bookings:*');
    await cache.delPattern('slots:*');
    await cache.del('admin:stats');
    await cache.del('analytics:dashboard');

    if (req.user?.id) {
      await pool.query(
        'INSERT INTO audit_logs (admin_id, action, details) VALUES ($1, $2, $3)',
        [
          req.user.id,
          'EDIT_BOOKING',
          `Edited booking #${id.substring(0, 8)}: ${slotDateStr} ${targetSlot.start_time}-${targetSlot.end_time}${newlyAppliedCoupon ? ` + Coupon ${appliedCouponCode}` : ''}`,
        ]
      ).catch(() => {});
    }

    if (existing.status === 'confirmed') {
      notificationScheduler.scheduleBookingNotifications({
        id,
        customer_phone: phone10,
        customer_name: existing.customer_name,
        turf_name: targetSlot.turf_name,
        date: targetSlot.date,
        start_time: targetSlot.start_time,
        end_time: targetSlot.end_time,
      });

      if (notify_whatsapp && phone10) {
        if (wantsSlotChange) {
          const oldDateStr = typeof existing.old_date === 'string'
            ? existing.old_date.substring(0, 10)
            : new Date(existing.old_date).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
          const previousSlotLabel = `${oldDateStr} (${formatTime12h(existing.old_start_time)} - ${formatTime12h(existing.old_end_time)})`;
          const newSlotLabel = `${slotDateStr} (${formatTime12h(targetSlot.start_time)} - ${formatTime12h(targetSlot.end_time)})`;

          whatsappService.sendBookingRescheduledNotice({
            phone: phone10,
            bookingId: id,
            customerName: existing.customer_name,
            facilityName: targetSlot.turf_name,
            previousSlotLabel,
            newSlotLabel,
            remainingAmount: newRemaining,
          }).catch(err => console.error('[TRANSFER BOOKING WHATSAPP ERROR]', err.message));
        } else {
          const slotTimeLabel = `${formatTime12h(targetSlot.start_time)} – ${formatTime12h(targetSlot.end_time)}`;
          whatsappService.sendBookingConfirmationTicket({
            phone: phone10,
            bookingId: id,
            customerName: existing.customer_name,
            turfName: targetSlot.turf_name,
            date: slotDateStr,
            slots: [slotTimeLabel],
            totalAmount: finalTotal,
            paidAmount: paidAmountNum,
            remainingAmount: newRemaining,
            paymentMethod: existing.payment_mode || (newRemaining > 0 ? 'pay_at_turf' : 'upi_qr'),
            couponCode: appliedCouponCode,
            discountAmount: appliedDiscount,
            multiHourDiscount,
            qrToken: existing.qr_token,
          }).catch(err => console.error('[EDIT BOOKING WHATSAPP ERROR]', err.message));
        }
      }
    }

    req.app.get('io').emit('booking_updated');
    return res.json({
      success: true,
      booking: updatedRes.rows[0],
      totalAmount: finalTotal,
      remainingAmount: newRemaining,
    });
  } catch (err) {
    console.error('[EDIT BOOKING ERROR]', err);
    return res.status(500).json({ error: 'Server error while updating booking: ' + err.message });
  }
});

// PATCH /api/bookings/:id/cancel - Admin cancels a booking (confirmed or pending)
router.patch('/:id/cancel', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const reason = req.body?.reason ? String(req.body.reason).trim() : '';

    // Fetch existing booking + customer + slot details before updating (prevents duplicate alerts if already cancelled)
    const existingRes = await pool.query(`
      SELECT b.id, b.status, b.payment_status, b.paid_amount,
             u.name as customer_name, u.phone as customer_phone, u.email as customer_email,
             s.date, s.start_time, s.end_time,
             COALESCE(t.name, t.facility_type, 'Sports Turf') as turf_name
      FROM bookings b
      JOIN users u ON b.user_id = u.id
      JOIN slots s ON b.slot_id = s.id
      JOIN turfs t ON s.turf_id = t.id
      WHERE b.id = $1
    `, [id]);

    if (existingRes.rows.length === 0) {
      return res.status(404).json({ error: 'Booking not found' });
    }

    const existing = existingRes.rows[0];
    if (existing.status === 'cancelled') {
      return res.json({ success: true, message: 'Booking is already cancelled', booking: existing });
    }

    // Update status to 'cancelled' and payment_status to 'refunded' if it was paid
    const result = await pool.query(
      `UPDATE bookings 
       SET status = 'cancelled', 
           payment_status = CASE WHEN payment_status = 'paid' THEN 'refunded' ELSE payment_status END
       WHERE id = $1 RETURNING *`,
      [id]
    );

    // Invalidate caches
    await cache.delPattern('bookings:*');
    await cache.delPattern('slots:*');
    await cache.del('admin:stats');
    await cache.del('analytics:dashboard');

    notificationScheduler.cancelBookingNotifications(id);

    // Rollback any redeemed coins or accrued points
    try {
      await loyaltyService.rollbackCoinsForBooking({ bookingId: id });
    } catch (loyaltyErr) {
      console.error('[LOYALTY ROLLBACK ERROR on cancel]', loyaltyErr.message);
    }

    // Notify customer via WhatsApp & Email automatically
    const slotDateStr = typeof existing.date === 'string'
      ? existing.date.substring(0, 10)
      : new Date(existing.date).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const slotTimeLabel = `${formatTime12h(existing.start_time)} – ${formatTime12h(existing.end_time)}`;
    const updatedBooking = result.rows[0];

    if (existing.customer_phone) {
      whatsappService.sendBookingCancellationNotice({
        phone: existing.customer_phone,
        bookingId: existing.id,
        customerName: existing.customer_name,
        turfName: existing.turf_name,
        date: slotDateStr,
        slotTime: slotTimeLabel,
        paidAmount: existing.paid_amount,
        paymentStatus: updatedBooking.payment_status,
        reason,
      }).catch(err => console.error('[CANCEL WHATSAPP NOTICE ERROR]', err.message));
    }

    if (existing.customer_email && existing.customer_email.includes('@')) {
      mailer.sendBookingCancelled({
        email: existing.customer_email.trim(),
        name: existing.customer_name,
        bookingId: existing.id.substring(0, 8).toUpperCase(),
        turfName: existing.turf_name,
        date: slotDateStr,
        slotTime: slotTimeLabel,
        paidAmount: existing.paid_amount,
        paymentStatus: updatedBooking.payment_status,
        reason,
      }).catch(err => console.error('[CANCEL EMAIL NOTICE ERROR]', err.message));
    }

    // Broadcast websocket event
    req.app.get('io').emit('booking_updated');

    res.json({ success: true, message: 'Booking cancelled successfully', booking: updatedBooking });
  } catch (err) {
    console.error('[CANCEL BOOKING ERROR]', err);
    res.status(500).json({ error: 'Server error during cancellation' });
  }
});

// POST /api/bookings/cleanup - Triggered by external cron job to clean up pending ghost bookings
router.post('/cleanup', async (req, res) => {
  try {
    const receivedSecret = req.headers['x-cron-secret'];
    const systemSecret = process.env.CRON_SECRET || 'super-secret-cron-key-12345';

    if (receivedSecret !== systemSecret) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const result = await pool.query(`
      DELETE FROM bookings 
      WHERE status = 'pending' 
      AND created_at < NOW() - INTERVAL '2 minutes'
      RETURNING id
    `);

    if (result.rowCount > 0) {
      console.log(`[CLEANUP CRON] Deleted ${result.rowCount} aged pending bookings.`);
      await cache.delPattern('slots:*');
      await cache.delPattern('bookings:*');
      req.app.get('io').emit('booking_updated');
    }

    res.json({ 
      success: true, 
      message: `Cleaned up ${result.rowCount} ghost bookings.` 
    });
  } catch (err) {
    console.error('[CLEANUP CRON ERROR]', err);
    res.status(500).json({ error: 'Server error during cleanup' });
  }
});

// ==========================================
// ==========================================
// DUAL-CHANNEL OTP (WHATSAPP & EMAIL) & STATIC UPI QR WORKFLOW
// ==========================================

// 1. Send OTP to customer's WhatsApp or Email
router.post('/send-otp', bookingLimiter, async (req, res) => {
  try {
    const { email, phone, name, channel = 'whatsapp' } = req.body;
    
    // Generate 4-digit code
    const otp = Math.floor(1000 + Math.random() * 9000).toString();
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 mins

    // WhatsApp verification
    if (channel === 'whatsapp' || (!email && phone)) {
      const phone10 = normalizeTo10Digits(phone);
      const cleanPhone = phone10.length === 10 ? '91' + phone10 : phone10;

      if (phone10.length !== 10) {
        return res.status(400).json({ error: 'Please enter a valid 10-digit mobile number' });
      }

      await pool.query(
        'DELETE FROM otp_verifications WHERE (phone = $1 OR phone = $2) AND verified = false',
        [cleanPhone, phone10]
      );
      await pool.query(
        'INSERT INTO otp_verifications (phone, otp_code, expires_at, channel) VALUES ($1, $2, $3, $4)',
        [cleanPhone, otp, expiresAt, 'whatsapp']
      );

      await cache.set(`otp:whatsapp:${cleanPhone}`, otp, 300);
      await cache.set(`otp:whatsapp:${phone10}`, otp, 300);

      // Send approved WhatsApp Authentication OTP template (works even when 24h window is closed)
      const templateRes = await whatsappService.sendAuthOtpMessage({ to: cleanPhone, otp });

      // Fallback: Also attempt text message in case window is already open
      if (!templateRes || !templateRes.success) {
        const waText = `🏏 *Shri Trimurti Fitness Club*\n\nYour slot verification code is: *${otp}*\n\nValid for 5 minutes. Enter this code on our website or reply with *VERIFY ${otp}* to confirm your booking!`;
        whatsappService.sendTextMessage({ to: cleanPhone, text: waText }).catch(() => {});
      }

      return res.json({
        success: true,
        channel: 'whatsapp',
        message: 'Verification code sent to your WhatsApp! Enter the 4-digit code, or tap the WhatsApp button to verify in 1 tap.',
        phone: phone10,
        verificationLink: `https://wa.me/919595153006?text=${encodeURIComponent(`VERIFY ${otp}`)}`,
      });
    }

    // Email verification
    if (!email || !email.includes('@')) {
      return res.status(400).json({ error: 'A valid email address is required' });
    }

    const cleanEmail = email.toLowerCase().trim();

    await pool.query('DELETE FROM otp_verifications WHERE email = $1 AND verified = false', [cleanEmail]);
    await pool.query(
      'INSERT INTO otp_verifications (email, otp_code, expires_at, channel) VALUES ($1, $2, $3, $4)',
      [cleanEmail, otp, expiresAt, 'email']
    );

    await cache.set(`otp:${cleanEmail}`, otp, 300);

    const mailRes = await mailer.sendBookingOTP({ email: cleanEmail, name, otp });

    res.json({
      success: true,
      channel: 'email',
      message: 'Verification code sent to your email',
      provider: mailRes?.provider || 'default',
    });
  } catch (err) {
    console.error('[SEND OTP ERROR]', err);
    res.status(500).json({ error: 'Failed to send OTP: ' + err.message });
  }
});

// 2. Verify OTP (via WhatsApp or Email)
router.post('/verify-otp', async (req, res) => {
  try {
    const { email, phone, otp, channel } = req.body;
    if (!otp) {
      return res.status(400).json({ error: 'OTP code is required' });
    }

    const cleanOtp = otp.toString().trim();
    const cleanEmail = email ? email.toLowerCase().trim() : null;
    const phone10 = phone ? normalizeTo10Digits(phone) : null;
    const cleanPhone = phone10 ? '91' + phone10 : null;

    // Verify WhatsApp Phone
    if (channel === 'whatsapp' || (cleanPhone && !cleanEmail)) {
      const result = await pool.query(
        `SELECT id, expires_at, phone FROM otp_verifications 
         WHERE (phone = $1 OR phone = $2) 
           AND otp_code = $3 
           AND verified = false 
           AND expires_at > NOW() 
         ORDER BY id DESC LIMIT 1`,
        [cleanPhone, phone10, cleanOtp]
      );

      if (result.rows.length === 0) {
        return res.status(400).json({ error: 'Invalid or expired OTP. Please request a new code.' });
      }

      await pool.query('UPDATE otp_verifications SET verified = true WHERE id = $1', [result.rows[0].id]);
      await cache.set(`otp_verified:whatsapp:${cleanPhone}`, 'true', 900);
      if (phone10) await cache.set(`otp_verified:whatsapp:${phone10}`, 'true', 900);

      const io = req.app.get('io');
      if (io) {
        io.emit('otp_verified', { phone: cleanPhone, phone10, channel: 'whatsapp' });
      }

      return res.json({ success: true, channel: 'whatsapp', message: 'Mobile number verified successfully!' });
    }

    // Verify Email
    if (cleanEmail) {
      const result = await pool.query(
        `SELECT id, expires_at FROM otp_verifications 
         WHERE email = $1 
           AND otp_code = $2 
           AND verified = false 
           AND expires_at > NOW() 
         ORDER BY id DESC LIMIT 1`,
        [cleanEmail, cleanOtp]
      );

      if (result.rows.length === 0) {
        return res.status(400).json({ error: 'Invalid or expired OTP. Please request a new code.' });
      }

      await pool.query('UPDATE otp_verifications SET verified = true WHERE id = $1', [result.rows[0].id]);
      await cache.set(`otp_verified:${cleanEmail}`, 'true', 900);

      const io = req.app.get('io');
      if (io) {
        io.emit('otp_verified', { email: cleanEmail, channel: 'email' });
      }

      return res.json({ success: true, channel: 'email', message: 'Email verified successfully!' });
    }

    return res.status(400).json({ error: 'Either email or mobile number is required to verify' });
  } catch (err) {
    console.error('[VERIFY OTP ERROR]', err);
    res.status(500).json({ error: 'Failed to verify OTP' });
  }
});

// 3. Submit Booking with UPI UTR (0% Gateway Fee)
router.post('/submit-upi', bookingLimiter, async (req, res) => {
  try {
    const {
      name,
      phone,
      email,
      slot_id,
      slot_ids,
      turf_id,
      date: customDate,
      start_time: customStartTime,
      end_time: customEndTime,
      table_number: customTableNumber = 1,
      utr_number,
      coupon_code,
      coins_redeemed,
    } = req.body;

    const hasCustomRange = Boolean(!slot_id && (!slot_ids || slot_ids.length === 0) && turf_id && customDate && customStartTime && customEndTime);
    if (!name || (!phone && !email) || (!slot_id && (!slot_ids || slot_ids.length === 0) && !hasCustomRange) || !utr_number) {
      return res.status(400).json({ error: 'Name, contact info (mobile number or email), slots, and UPI Ref ID are required' });
    }

    const cleanEmail = email ? email.toLowerCase().trim() : '';
    const phone10 = phone ? normalizeTo10Digits(phone) : '';
    const cleanPhone = phone10 ? '91' + phone10 : '';
    const cleanUtr = utr_number.trim();

    if (cleanUtr.length < 4) {
      return res.status(400).json({ error: 'Please enter at least the last 4 digits of your UPI Ref ID' });
    }

    // Check duplicate UTR across all time (4-digit suffix collision or exact 12-digit match)
    const duplicateQuery = cleanUtr.length < 10
      ? "SELECT id FROM bookings WHERE (utr_number = $1 OR utr_number LIKE '%' || $1) AND status NOT IN ('cancelled', 'rejected')"
      : "SELECT id FROM bookings WHERE utr_number = $1 AND status NOT IN ('cancelled', 'rejected')";

    const duplicateUtr = await pool.query(duplicateQuery, [cleanUtr]);
    if (duplicateUtr.rows.length > 0) {
      if (cleanUtr.length < 10) {
        return res.status(400).json({
          error: `The 4-digit reference (${cleanUtr}) was previously used for another booking. Please enter your full 12-digit UPI Ref ID from your payment receipt to verify.`,
          requiresFullUtr: true,
        });
      }
      return res.status(400).json({ error: 'This 12-digit UPI Ref ID has already been submitted for another booking' });
    }

    // Check OTP verification: Either Email OR WhatsApp Phone must be verified
    let isVerified = false;

    if (cleanEmail) {
      const emailRecord = await pool.query(
        "SELECT id FROM otp_verifications WHERE email = $1 AND verified = true AND created_at > NOW() - INTERVAL '30 minutes'",
        [cleanEmail]
      );
      const cachedEmail = await cache.get(`otp_verified:${cleanEmail}`);
      if (emailRecord.rows.length > 0 || cachedEmail) {
        isVerified = true;
      }
    }

    if (!isVerified && phone10) {
      const phoneRecord = await pool.query(
        "SELECT id FROM otp_verifications WHERE (phone = $1 OR phone = $2) AND verified = true AND created_at > NOW() - INTERVAL '30 minutes'",
        [cleanPhone, phone10]
      );
      const cachedPhone = (await cache.get(`otp_verified:whatsapp:${cleanPhone}`)) || (await cache.get(`otp_verified:whatsapp:${phone10}`));
      if (phoneRecord.rows.length > 0 || cachedPhone) {
        isVerified = true;
      }
    }

    if (!isVerified) {
      return res.status(400).json({ error: 'Please verify your mobile number (WhatsApp OTP) or email before submitting your booking' });
    }

    let targetSlotIds = slot_ids && slot_ids.length > 0 ? slot_ids : (slot_id ? [slot_id] : []);
    if (hasCustomRange) {
      const resolved = await findOrCreateBookableSlot(pool, {
        turfId: turf_id,
        date: customDate,
        startTime: customStartTime,
        endTime: customEndTime,
        tableNumber: customTableNumber,
        isManual: false,
      });
      if (resolved.error) {
        return res.status(resolved.status || 400).json({ error: resolved.error });
      }
      targetSlotIds = [resolved.slot.id];
    }

    // Check slots
    const slotsQuery = await pool.query(
      'SELECT s.*, t.facility_type, t.name as turf_name, t.physical_resource_id FROM slots s JOIN turfs t ON s.turf_id = t.id WHERE s.id = ANY($1)',
      [targetSlotIds]
    );

    if (slotsQuery.rows.length !== targetSlotIds.length) {
      return res.status(400).json({ error: 'One or more selected slots could not be found' });
    }

    const todayIST = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const nowIST = new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour12: false });

    for (const slot of slotsQuery.rows) {
      const slotDateStr = typeof slot.date === 'string'
        ? slot.date.substring(0, 10)
        : new Date(slot.date).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

      if (slotDateStr < todayIST || (slotDateStr === todayIST && slot.start_time <= nowIST)) {
        return res.status(400).json({ error: `Slot ${slot.start_time} on ${slotDateStr} has already passed` });
      }

      const activeBlock = await getActiveBookingBlockForDate(slotDateStr);
      if (activeBlock) {
        return res.status(400).json({ error: formatBlockErrorMessage(activeBlock) });
      }

      const arenaClosure = await pool.query(
        'SELECT reason FROM arena_closures WHERE date = $1 AND (turf_id IS NULL OR turf_id = $2)',
        [slot.date, slot.turf_id]
      );
      if (arenaClosure.rows.length > 0) {
        return res.status(400).json({
          error: `Arena is closed on this date for: ${arenaClosure.rows[0].reason}`
        });
      }

      const conflict = await pool.query(`
        SELECT b.id FROM bookings b
        JOIN slots sc ON b.slot_id = sc.id
        JOIN turfs tc ON sc.turf_id = tc.id
        WHERE b.status NOT IN ('cancelled', 'rejected')
        AND sc.date = $1
        AND sc.start_time < $3::time
        AND sc.end_time > $2::time
        AND (
          (sc.turf_id = $4 AND COALESCE(sc.table_number, 1) = $5)
          OR ($6::int IS NOT NULL AND tc.physical_resource_id = $6::int)
        )
      `, [slot.date, slot.start_time, slot.end_time, slot.turf_id, Number(slot.table_number) || 1, slot.physical_resource_id || null]);

      if (conflict.rows.length > 0) {
        return res.status(400).json({ error: `Slot ${slot.start_time} - ${slot.end_time} is already booked` });
      }
    }

    // Create or find user - save strictly 10 digits without country code
    let userResult;
    if (phone10) {
      userResult = await pool.query('SELECT * FROM users WHERE phone = $1', [phone10]);
    } else if (cleanEmail) {
      userResult = await pool.query('SELECT * FROM users WHERE email = $1', [cleanEmail]);
    }

    let userId;
    if (!userResult || userResult.rows.length === 0) {
      const newUser = await pool.query(
        'INSERT INTO users (name, phone, email, role) VALUES ($1, $2, $3, $4) RETURNING id',
        [name, phone10 || null, cleanEmail || null, 'user']
      );
      userId = newUser.rows[0].id;
    } else {
      userId = userResult.rows[0].id;
      if (cleanEmail && !userResult.rows[0].email) {
        await pool.query('UPDATE users SET email = $1 WHERE id = $2', [cleanEmail, userId]);
      }
      if (phone10 && !userResult.rows[0].phone) {
        await pool.query('UPDATE users SET phone = $1 WHERE id = $2', [phone10, userId]);
      }
    }

    const createdBookings = [];
    let grandTotal = 0;
    let totalDurationMins = 0;
    const slotTimes = [];
    const firstSlot = slotsQuery.rows[0];

    for (const slot of slotsQuery.rows) {
      const price = Number(slot.price) || 800;
      grandTotal += price;
      const dur = Math.max(60, timeToMinutes(slot.end_time) - timeToMinutes(slot.start_time));
      totalDurationMins += dur;
      slotTimes.push(`${slot.start_time.substring(0, 5)} - ${slot.end_time.substring(0, 5)}`);
    }

    const slotCount = Math.max(1, Math.floor(totalDurationMins / 60));

    // Check if user already has an adjacent continuous booking on the same date & facility
    if (firstSlot) {
      const firstDateStr = typeof firstSlot.date === 'string'
        ? firstSlot.date.substring(0, 10)
        : new Date(firstSlot.date).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
      const lastSlot = slotsQuery.rows[slotsQuery.rows.length - 1];
      const hasAdjacent = await hasAdjacentSameUserBooking(pool, {
        userId,
        customerPhone: phone10,
        turfId: firstSlot.turf_id,
        physicalResourceId: firstSlot.physical_resource_id || null,
        date: firstDateStr,
        startTime: firstSlot.start_time,
        endTime: lastSlot.end_time,
        tableNumber: firstSlot.table_number || 1,
      });
      if (hasAdjacent && totalDurationMins >= 60) {
        const extraHourDiscount = await getExtraHourDiscountAmount();
        grandTotal = Math.max(300, grandTotal - extraHourDiscount);
      }
    }

    // Process coupon validation & discount calculation using unified couponService
    let appliedCoupon = null;
    let couponDiscount = 0;

    if (coupon_code && typeof coupon_code === 'string' && coupon_code.trim()) {
      const couponValidation = await couponService.validateCouponCode({
        code: coupon_code,
        phone: phone10,
        amount: grandTotal,
        slotCount,
      });

      if (couponValidation.valid) {
        appliedCoupon = couponValidation.coupon;
        couponDiscount = couponValidation.discount_amount;
      }
    }

    // Process Trimurti Coins loyalty redemption if requested
    let coinsToRedeem = Number(coins_redeemed) || 0;
    let coinsDiscount = 0;
    if (coinsToRedeem > 0 && phone10) {
      try {
        const preview = await loyaltyService.previewRedemption({
          phone: phone10,
          slotPrice: Math.max(0, grandTotal - couponDiscount),
        });
        if (preview.canRedeem && preview.maxRedeemableCoins > 0) {
          const maxAllowedCoins = Math.max(0, (grandTotal - couponDiscount) - 300);
          coinsToRedeem = Math.min(coinsToRedeem, preview.maxRedeemableCoins, maxAllowedCoins);
          coinsDiscount = coinsToRedeem * (preview.coinValueInr || 1.0);
        } else {
          coinsToRedeem = 0;
        }
      } catch (err) {
        console.error('[LOYALTY REDEEM PREVIEW ERROR]', err.message);
        coinsToRedeem = 0;
      }
    }

    const totalDiscount = couponDiscount + coinsDiscount;
    const finalPayable = Math.max(300, grandTotal - totalDiscount);

    // Check if bank SMS credit was already received for this payment (Race condition: Bank SMS arrived first)
    const cachedMatch = await bankSmsMatchingService.checkCachedBankCreditForUtr({
      amount: finalPayable,
      utr: cleanUtr,
    });
    const isAutoApproved = cachedMatch.matched;
    const initialPaymentMode = isAutoApproved ? 'bank_sms' : 'upi_qr';

    for (let i = 0; i < slotsQuery.rows.length; i++) {
      const slot = slotsQuery.rows[i];
      const price = Number(slot.price) || 800;
      // Allocate discount to the first slot, respecting the ₹300 minimum floor
      const slotPaid = i === 0 ? Math.max(300, price - totalDiscount) : price;

      const bookingRes = await pool.query(`
        INSERT INTO bookings (
          user_id, slot_id, status, payment_status, paid_amount, remaining_amount, 
          is_manual, payment_mode, utr_number, coupon_code, discount_amount,
          coins_redeemed, coins_discount_amount, loyalty_status
        ) VALUES ($1, $2, 'pending_verification', 'pending', $3, 0, false, $4, $5, $6, $7, $8, $9, $10)
        RETURNING *
      `, [
        userId, slot.id, slotPaid, initialPaymentMode, cleanUtr,
        appliedCoupon ? appliedCoupon.code : null, i === 0 ? couponDiscount : 0,
        i === 0 ? coinsToRedeem : 0,
        i === 0 ? coinsDiscount : 0,
        i === 0 && coinsToRedeem > 0 ? 'redeemed' : 'none'
      ]);

      createdBookings.push(bookingRes.rows[0]);
    }

    // Record coupon redemption if applied
    if (appliedCoupon && createdBookings.length > 0 && phone10) {
      await couponService.recordRedemptionInTransaction(pool, {
        couponId: appliedCoupon.id,
        bookingId: createdBookings[0].id,
        phone: phone10,
        discountAmount: couponDiscount,
        finalPaidAmount: finalPayable,
      });
    }

    // Record loyalty coins deduction atomically in ledger
    if (coinsToRedeem > 0 && createdBookings.length > 0 && phone10) {
      try {
        await loyaltyService.applyRedemptionInTransaction(pool, {
          bookingId: createdBookings[0].id,
          phone: phone10,
          coinsToRedeem,
          channel: 'web',
        });
      } catch (coinDeductErr) {
        console.error('[LOYALTY DEDUCT ERROR on submit-upi]', coinDeductErr.message);
      }
    }

    const turfName = firstSlot.turf_name || firstSlot.facility_type || 'Sports Turf';
    const dateFormatted = typeof firstSlot.date === 'string' ? firstSlot.date.substring(0, 10) : new Date(firstSlot.date).toISOString().split('T')[0];

    if (isAutoApproved) {
      // 1. Claim cached credit to prevent double usage
      await bankSmsMatchingService.claimCachedCreditForBooking(cachedMatch.credit.id, createdBookings[0].id);

      // 2. Auto-approve all created slots
      for (const cb of createdBookings) {
        await adminBookingService.approveBookingById({
          bookingId: cb.id,
          io: req.app.get('io'),
          adminIdentifier: 'system_bank_sms',
        });
      }

      // 3. Notify Admin's personal WhatsApp in real-time
      const adminPhones = getAdminNotificationPhones();
      const adminAlert =
`⚡ *AUTO-APPROVED BY BANK SMS* 🏦

📋 *Booking ID:* #${createdBookings[0].id.substring(0, 8).toUpperCase()}
🏟️ *Facility:* ${turfName}
📅 *Date:* ${dateFormatted}
⏰ *Time:* ${slotTimes.join(', ')}
👤 *Player:* ${name} (+91 ${phone10})
💰 *Amount:* ₹${finalPayable}
💳 *Bank UTR:* ${cachedMatch.credit.utr_number}

✅ Pre-cached Bank SMS matched! Official Entry Pass with QR code generated and sent to customer.`;

      for (const adminPhone of adminPhones) {
        whatsappService.sendTextMessage({ to: adminPhone, text: adminAlert }).catch(() => {});
      }
    } else {
      // Send standard pending verification email alert to customer
      if (cleanEmail) {
        mailer.sendBookingReceived({
          email: cleanEmail,
          name,
          bookingId: createdBookings[0].id.substring(0, 8).toUpperCase(),
          turfName,
          date: dateFormatted,
          slots: slotTimes,
          totalAmount: finalPayable,
          utrNumber: cleanUtr,
        }).catch(err => console.error('[MAILER ERROR on booking received]', err));
      }

      if (cleanPhone) {
        whatsappService.sendBookingSubmittedReceipt({
          phone: cleanPhone,
          customerName: name,
          turfName,
          bookingId: createdBookings[0].id,
          date: dateFormatted,
          slots: slotTimes,
          totalAmount: finalPayable,
          utrNumber: cleanUtr,
        }).catch(err => console.error('[WHATSAPP SUBMITTED RECEIPT ERROR]', err));
      }

      // Notify Admin's personal WhatsApp in real-time
      adminBookingService.notifyAdminNewBooking({
        bookingId: createdBookings[0].id,
        io: req.app.get('io'),
      }).catch(err => console.error('[NOTIFY ADMIN ON WEB BOOKING ERROR]', err));
    }

    await cache.delPattern('bookings:*');
    await cache.delPattern('slots:*');
    await cache.del('admin:stats');

    req.app.get('io').emit('booking_updated');

    res.status(201).json({
      success: true,
      autoApproved: isAutoApproved,
      status: isAutoApproved ? 'confirmed' : 'pending_verification',
      message: isAutoApproved
        ? 'Payment verified instantly via Bank SMS! Your booking is confirmed.'
        : 'Booking submitted successfully! Awaiting arena payment verification.',
      bookings: createdBookings,
      totalAmount: grandTotal,
      finalPayable: finalPayable,
      discountAmount: totalDiscount,
      couponCode: appliedCoupon ? appliedCoupon.code : null,
      bookingId: createdBookings[0].id.substring(0, 8).toUpperCase(),
    });
  } catch (err) {
    console.error('[SUBMIT UPI BOOKING ERROR]', err);
    res.status(500).json({ error: 'Server error while submitting booking: ' + err.message });
  }
});

// 3.5. 1-Tap Secure Admin Action Link (handles both full URL and compact micro short link)
async function handleQuickVerify(req, res) {
  try {
    let action = req.query.action || req.params.action;
    let id = req.query.id || req.params.code;
    let token = req.query.token || req.params.token;

    if (!action || !id || !token) {
      return res.status(400).send(adminBookingService.renderAdminResultHtml({
        success: false,
        message: 'Missing verification parameters.',
      }));
    }

    const rawAction = String(action).toLowerCase();
    if (rawAction === 'a' || rawAction === 'approve') {
      action = 'approve';
    } else if (rawAction === 'r' || rawAction === 'reject') {
      action = 'reject';
    } else {
      return res.status(400).send(adminBookingService.renderAdminResultHtml({
        success: false,
        message: 'Invalid action requested.',
      }));
    }

    let bookingId = id;
    // If id is a short code (e.g. 8 chars), find the full UUID in database
    if (id.length < 32) {
      const bRes = await pool.query(
        `SELECT id FROM bookings WHERE id::text ILIKE $1 LIMIT 1`,
        [`${id.toLowerCase()}%`]
      );
      if (bRes.rows.length === 0) {
        return res.status(404).send(adminBookingService.renderAdminResultHtml({
          success: false,
          message: `Booking #${id.toUpperCase()} not found or already verified.`,
        }));
      }
      bookingId = bRes.rows[0].id;
    }

    const isValid = adminBookingService.verifyAdminActionToken(bookingId, action, token);
    if (!isValid) {
      return res.status(403).send(adminBookingService.renderAdminResultHtml({
        success: false,
        message: 'This approval link is invalid or has expired.',
      }));
    }

    if (action === 'approve') {
      const result = await adminBookingService.approveBookingById({
        bookingId,
        io: req.app.get('io'),
        adminIdentifier: '1-tap-whatsapp-link',
      });
      return res.send(adminBookingService.renderAdminResultHtml(result));
    } else if (action === 'reject') {
      const result = await adminBookingService.rejectBookingById({
        bookingId,
        io: req.app.get('io'),
        adminIdentifier: '1-tap-whatsapp-link',
      });
      return res.send(adminBookingService.renderAdminResultHtml(result));
    }
  } catch (err) {
    console.error('[QUICK VERIFY ERROR]', err);
    res.status(500).send(adminBookingService.renderAdminResultHtml({
      success: false,
      message: 'Server error: ' + err.message,
    }));
  }
}

router.get('/quick-verify', handleQuickVerify);
router.get('/v/:action/:code/:token', handleQuickVerify);
router.handleQuickVerify = handleQuickVerify;

// 4. Admin verify UPI payment (Approve or Reject from Dashboard)
router.post('/:id/verify-upi', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const { action, reason } = req.body; // 'approve' or 'reject'

    if (!['approve', 'reject'].includes(action)) {
      return res.status(400).json({ error: 'Action must be approve or reject' });
    }

    const io = req.app.get('io');
    const adminIdentifier = req.user ? `${req.user.name || req.user.email} (Dashboard)` : 'admin';

    if (action === 'approve') {
      const result = await adminBookingService.approveBookingById({
        bookingId: id,
        io,
        adminIdentifier,
      });
      if (!result.success) {
        return res.status(400).json({ error: result.message });
      }
      return res.json({ success: true, message: result.message, booking: result });
    } else {
      const result = await adminBookingService.rejectBookingById({
        bookingId: id,
        io,
        adminIdentifier,
        reason,
      });
      if (!result.success) {
        return res.status(400).json({ error: result.message });
      }
      return res.json({ success: true, message: result.message });
    }
  } catch (err) {
    console.error('[VERIFY UPI ROUTE ERROR]', err);
    res.status(500).json({ error: 'Server error: ' + err.message });
  }
});

// Cron / Admin trigger: Send today's booking schedule digest to Admin WhatsApp numbers
async function handleDailyDigestTrigger(req, res) {
  try {
    const expectedSecret = process.env.CRON_SECRET || process.env.JWT_SECRET;
    const providedSecret = req.headers['x-cron-secret'] || req.query.secret || req.body?.secret;

    let authorized = Boolean(expectedSecret && providedSecret && String(providedSecret) === String(expectedSecret));
    if (!authorized && req.headers.authorization?.startsWith('Bearer ')) {
      try {
        const jwt = require('jsonwebtoken');
        const decoded = jwt.verify(req.headers.authorization.split(' ')[1], process.env.JWT_SECRET);
        if (decoded && decoded.id) authorized = true;
      } catch {}
    }

    if (!authorized) {
      return res.status(401).json({ error: 'Unauthorized cron trigger' });
    }

    const force = String(req.query.force || req.body?.force || '') === 'true';
    const targetDate = req.query.date || req.body?.date || null;
    const result = await adminBookingService.sendDailyBookingDigestToAdmins({ force, targetDate });
    return res.json(result);
  } catch (err) {
    console.error('[DAILY DIGEST ROUTE ERROR]', err);
    return res.status(500).json({ error: 'Server error: ' + err.message });
  }
}

router.get('/admin/daily-digest', handleDailyDigestTrigger);
router.post('/admin/daily-digest', handleDailyDigestTrigger);

module.exports = router;
