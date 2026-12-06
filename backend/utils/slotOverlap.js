const pool = require('../config/db');
const { getActiveBookingBlockForDate, formatBlockErrorMessage } = require('./bookingWindow');
const { getLiveSettings } = require('../services/settingsService');

async function getExtraHourDiscountAmount() {
  try {
    const settings = await getLiveSettings();
    const raw = settings?.multi_hour_discount_per_hour;
    if (raw !== undefined && raw !== null && raw !== '') {
      return Math.max(0, Math.round(Number(raw) || 0));
    }
  } catch (err) {
    // Fallback to default 100
  }
  return 100;
}

/**
 * Converts "HH:MM" or "HH:MM:SS" to total minutes since midnight.
 */
function timeToMinutes(timeStr) {
  if (!timeStr) return 0;
  const parts = String(timeStr).trim().split(':');
  const h = parseInt(parts[0], 10) || 0;
  const m = parseInt(parts[1], 10) || 0;
  return h * 60 + m;
}

/**
 * Converts minutes since midnight to "HH:MM:SS".
 */
function minutesToTimeStr(totalMinutes) {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`;
}

/**
 * Normalizes "HH:MM" or "HH:MM:SS" to "HH:MM:SS".
 */
function normalizeTimeStr(timeStr) {
  return minutesToTimeStr(timeToMinutes(timeStr));
}

/**
 * Calculates pro-rata price in 30-minute increments across Day (<18:00) and Night (>=18:00)
 * as well as Weekday vs Weekend rates for a turf, plus continuous multi-hour discount
 * (₹100 off per full extra hour beyond the first 60 minutes).
 */
function calculateRangePriceBreakdown(turf, dateStr, startTimeStr, endTimeStr, extraHourDiscount = 100) {
  const startMin = timeToMinutes(startTimeStr);
  const endMin = timeToMinutes(endTimeStr);
  if (endMin <= startMin) {
    const fallback = Math.round(Number(turf.weekday_day_price || 700));
    return {
      regularPrice: fallback,
      multiHourDiscount: 0,
      finalPrice: fallback,
      durationMinutes: 60,
      slotCount: 1,
    };
  }

  const [y, m, d] = String(dateStr).substring(0, 10).split('-').map(Number);
  const dayOfWeek = new Date(y, m - 1, d).getDay();
  const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;

  const dayRate = Number(isWeekend ? (turf.weekend_day_price || 700) : (turf.weekday_day_price || 700));
  const nightRate = Number(isWeekend ? (turf.weekend_night_price || 1000) : (turf.weekday_night_price || 900));

  let total = 0;
  for (let cur = startMin; cur < endMin; cur += 30) {
    const stepEnd = Math.min(cur + 30, endMin);
    const fractionOfHour = (stepEnd - cur) / 60;
    const hourlyRate = cur >= 18 * 60 ? nightRate : dayRate;
    total += hourlyRate * fractionOfHour;
  }

  const regularPrice = Math.round(total);
  const durationMinutes = endMin - startMin;
  const slotCount = Math.max(1, Math.floor(durationMinutes / 60));
  const extraFullHours = Math.floor(Math.max(0, durationMinutes - 60) / 60);
  const perExtraHr = Math.max(0, Math.round(Number(extraHourDiscount) || 0));
  const multiHourDiscount = extraFullHours * perExtraHr;
  const finalPrice = Math.max(0, regularPrice - multiHourDiscount);

  return {
    regularPrice,
    multiHourDiscount,
    finalPrice,
    durationMinutes,
    slotCount,
  };
}

/**
 * Calculates final range price including continuous full extra-hour discount.
 */
function calculateRangePrice(turf, dateStr, startTimeStr, endTimeStr, extraHourDiscount = 100) {
  return calculateRangePriceBreakdown(turf, dateStr, startTimeStr, endTimeStr, extraHourDiscount).finalPrice;
}

/**
 * Checks if any active (non-cancelled, non-rejected) booking overlaps [startTime, endTime]
 * on the same turf (and table_number) or any turf sharing the same physical_resource_id.
 */
async function hasOverlappingBooking(db, { turfId, physicalResourceId, date, startTime, endTime, tableNumber = 1, excludeBookingId = null }) {
  const q = `
    SELECT b.id, s_check.start_time, s_check.end_time, t_check.name as facility_name
    FROM bookings b
    JOIN slots s_check ON b.slot_id = s_check.id
    JOIN turfs t_check ON s_check.turf_id = t_check.id
    WHERE b.status NOT IN ('cancelled', 'rejected')
      AND ($7::uuid IS NULL OR b.id <> $7::uuid)
      AND s_check.date = $1::date
      AND s_check.start_time < $3::time
      AND s_check.end_time > $2::time
      AND (
        (s_check.turf_id = $4 AND COALESCE(s_check.table_number, 1) = $5)
        OR ($6::int IS NOT NULL AND t_check.physical_resource_id = $6::int)
      )
    LIMIT 1
  `;
  const res = await db.query(q, [
    date,
    normalizeTimeStr(startTime),
    normalizeTimeStr(endTime),
    turfId,
    Number(tableNumber) || 1,
    physicalResourceId || null,
    excludeBookingId || null,
  ]);
  return res.rows[0] || null;
}

/**
 * Checks if the same user (by userId or normalized 10-digit phone) already has an active
 * adjacent back-to-back booking on the same date & facility/shared resource
 * (ending right when [startTime, endTime] begins, or starting right when it ends).
 */
async function hasAdjacentSameUserBooking(db, {
  userId = null,
  customerPhone = null,
  turfId,
  physicalResourceId = null,
  date,
  startTime,
  endTime,
  tableNumber = 1,
  excludeBookingId = null,
}) {
  const cleanPhone = customerPhone ? String(customerPhone).replace(/\D/g, '').slice(-10) : '';
  if (!userId && (!cleanPhone || cleanPhone.length !== 10)) {
    return false;
  }

  const q = `
    SELECT b.id
    FROM bookings b
    JOIN slots s_check ON b.slot_id = s_check.id
    JOIN turfs t_check ON s_check.turf_id = t_check.id
    JOIN users u ON b.user_id = u.id
    WHERE b.status NOT IN ('cancelled', 'rejected')
      AND ($9::uuid IS NULL OR b.id <> $9::uuid)
      AND s_check.date = $1::date
      AND (s_check.end_time = $2::time OR s_check.start_time = $3::time)
      AND (
        (s_check.turf_id = $4 AND COALESCE(s_check.table_number, 1) = $5)
        OR ($6::int IS NOT NULL AND t_check.physical_resource_id = $6::int)
      )
      AND (
        ($7::uuid IS NOT NULL AND b.user_id = $7::uuid)
        OR ($8 <> '' AND RIGHT(REGEXP_REPLACE(COALESCE(u.phone, ''), '[^0-9]', '', 'g'), 10) = $8)
      )
    LIMIT 1
  `;

  const res = await db.query(q, [
    date,
    normalizeTimeStr(startTime),
    normalizeTimeStr(endTime),
    turfId,
    Number(tableNumber) || 1,
    physicalResourceId || null,
    userId || null,
    cleanPhone,
    excludeBookingId || null,
  ]);
  return res.rows.length > 0;
}

/**
 * Checks if any active tournament overlaps [startTime, endTime] on the given date.
 */
async function findOverlappingTournament(db, { turf, date, startTime, endTime }) {
  const res = await db.query(`
    SELECT t.name, t.is_full_day, t.daily_start_time, t.daily_end_time
    FROM tournaments t
    WHERE t.is_active = true
      AND (
        LOWER(t.sport_type) = LOWER($1)
        OR ($2::int IS NOT NULL AND EXISTS (
          SELECT 1 FROM turfs shared_t
          WHERE shared_t.physical_resource_id = $2::int
            AND LOWER(shared_t.facility_type) = LOWER(t.sport_type)
        ))
      )
      AND $3::date >= t.start_date::date
      AND $3::date <= t.end_date::date
    ORDER BY t.created_at DESC
    LIMIT 1
  `, [turf.facility_type, turf.physical_resource_id || null, date]);

  if (res.rows.length === 0) return null;
  const tMatch = res.rows[0];
  if (tMatch.is_full_day) return tMatch;

  const sStart = timeToMinutes(startTime);
  const sEnd = timeToMinutes(endTime);
  const tStart = timeToMinutes(tMatch.daily_start_time || '18:00');
  const tEnd = timeToMinutes(tMatch.daily_end_time || '23:00');

  const overlaps = tStart <= tEnd
    ? (sStart < tEnd && sEnd > tStart)
    : (sStart >= tStart || sEnd <= tEnd);

  return overlaps ? tMatch : null;
}

/**
 * Validates availability and returns an existing or newly created slots row
 * for any custom start_time / end_time (including :30 and multi-hour ranges).
 */
async function findOrCreateBookableSlot(db, {
  turfId,
  date,
  startTime,
  endTime,
  tableNumber = 1,
  isManual = false,
  excludeBookingId = null,
}) {
  const client = db || pool;
  const normStart = normalizeTimeStr(startTime);
  const normEnd = normalizeTimeStr(endTime);
  const startMin = timeToMinutes(normStart);
  const endMin = timeToMinutes(normEnd);
  const tbl = Number(tableNumber) || 1;

  if (endMin <= startMin) {
    return { error: 'End time must be after start time', status: 400 };
  }

  const turfRes = await client.query('SELECT * FROM turfs WHERE id = $1 AND is_active = true', [turfId]);
  if (turfRes.rows.length === 0) {
    return { error: 'Facility not found or inactive', status: 404 };
  }
  const turf = turfRes.rows[0];

  const openMin = (Number(turf.opening_hour) || 5) * 60;
  const closeMin = (Number(turf.closing_hour) || 23) * 60;
  if (startMin < openMin || endMin > closeMin) {
    return { error: `Selected time must be within facility operating hours (${turf.opening_hour}:00 - ${turf.closing_hour}:00)`, status: 400 };
  }

  // Ensure slot is not in the past (IST)
  const todayIST = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const nowIST = new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour12: false });
  if (date < todayIST || (date === todayIST && normStart <= nowIST)) {
    return { error: 'Cannot book a time slot that has already passed', status: 400 };
  }

  // Check booking_blocks and arena_closures
  const activeBlock = await getActiveBookingBlockForDate(date);
  if (activeBlock) {
    return { error: formatBlockErrorMessage(activeBlock), status: 400 };
  }

  const closureRes = await client.query(
    'SELECT reason FROM arena_closures WHERE date = $1::date AND (turf_id IS NULL OR turf_id = $2)',
    [date, turf.id]
  );
  if (closureRes.rows.length > 0) {
    return { error: `Arena is closed on this date for: ${closureRes.rows[0].reason || 'maintenance'}`, status: 400 };
  }

  // Check tournament overlap for public bookings
  if (!isManual) {
    const tOverlap = await findOverlappingTournament(client, {
      turf,
      date,
      startTime: normStart,
      endTime: normEnd,
    });
    if (tOverlap) {
      return { error: `This time is reserved for ${tOverlap.name}`, status: 400 };
    }
  }

  // Check overlapping bookings
  const overlap = await hasOverlappingBooking(client, {
    turfId: turf.id,
    physicalResourceId: turf.physical_resource_id,
    date,
    startTime: normStart,
    endTime: normEnd,
    tableNumber: tbl,
    excludeBookingId,
  });
  if (overlap) {
    return { error: 'This time range overlaps with an existing booking on this turf', status: 400 };
  }

  // Check if an unblocked slots row already exists
  const existingSlot = await client.query(
    `SELECT s.*, COALESCE(t.name, t.facility_type, 'Arena Turf') as turf_name
     FROM slots s
     JOIN turfs t ON s.turf_id = t.id
     WHERE s.turf_id = $1 AND s.date = $2::date AND s.start_time = $3::time AND s.end_time = $4::time AND COALESCE(s.table_number, 1) = $5
     LIMIT 1`,
    [turf.id, date, normStart, normEnd, tbl]
  );

  const extraHourDiscount = await getExtraHourDiscountAmount();

  if (existingSlot.rows.length > 0) {
    const slot = existingSlot.rows[0];
    if (!slot.is_available) {
      return { error: 'This time slot has been blocked by admin', status: 400 };
    }
    const freshPrice = calculateRangePrice(turf, date, normStart, normEnd, extraHourDiscount);
    if (Number(slot.price) !== freshPrice) {
      await client.query('UPDATE slots SET price = $1 WHERE id = $2', [freshPrice, slot.id]);
      slot.price = freshPrice;
    }
    return { slot, turf };
  }

  // Check if an hourly base slot inside [start, end) was explicitly blocked by admin
  const blockedOverlap = await client.query(
    `SELECT id FROM slots
     WHERE turf_id = $1 AND date = $2::date AND COALESCE(table_number, 1) = $3
       AND is_available = false
       AND start_time < $5::time AND end_time > $4::time
     LIMIT 1`,
    [turf.id, date, tbl, normStart, normEnd]
  );
  if (blockedOverlap.rows.length > 0) {
    return { error: 'Part of this time range is blocked by admin', status: 400 };
  }

  const price = calculateRangePrice(turf, date, normStart, normEnd, extraHourDiscount);
  const inserted = await client.query(
    `INSERT INTO slots (turf_id, date, start_time, end_time, price, table_number, is_available)
     VALUES ($1, $2::date, $3::time, $4::time, $5, $6, true)
     ON CONFLICT (turf_id, date, start_time, end_time, table_number) DO UPDATE
       SET price = EXCLUDED.price
     RETURNING *`,
    [turf.id, date, normStart, normEnd, price, tbl]
  );

  const slot = {
    ...inserted.rows[0],
    turf_name: turf.name || turf.facility_type || 'Arena Turf',
  };
  return { slot, turf };
}

/**
 * Generates available flexible start-time options (every 30 mins, e.g. :00 and :30)
 * for a given turf, date, and duration (in minutes, e.g. 60, 90, 120).
 */
async function getFlexibleStartOptions({
  turf,
  date,
  durationMinutes = 60,
  intervalMinutes = 30,
  tableNumber = 1,
  excludeBookingId = null,
}) {
  const openMin = (Number(turf.opening_hour) || 5) * 60;
  const closeMin = (Number(turf.closing_hour) || 23) * 60;
  const dur = Math.max(30, Number(durationMinutes) || 60);
  const step = Math.max(30, Number(intervalMinutes) || 30);
  const tbl = Number(tableNumber) || 1;

  const todayIST = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const nowIST = new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour12: false });
  const nowMin = date === todayIST ? timeToMinutes(nowIST) : -1;

  // Fetch all active bookings on this turf or shared physical resource
  const bookingsRes = await pool.query(`
    SELECT s.start_time, s.end_time
    FROM bookings b
    JOIN slots s ON b.slot_id = s.id
    JOIN turfs t ON s.turf_id = t.id
    WHERE b.status NOT IN ('cancelled', 'rejected')
      AND ($5::uuid IS NULL OR b.id <> $5::uuid)
      AND s.date = $1::date
      AND (
        (s.turf_id = $2 AND COALESCE(s.table_number, 1) = $3)
        OR ($4::int IS NOT NULL AND t.physical_resource_id = $4::int)
      )
  `, [date, turf.id, tbl, turf.physical_resource_id || null, excludeBookingId || null]);

  const busyRanges = bookingsRes.rows.map((r) => ({
    start: timeToMinutes(r.start_time),
    end: timeToMinutes(r.end_time),
  }));

  // Fetch admin-blocked slots
  const blockedRes = await pool.query(`
    SELECT start_time, end_time FROM slots
    WHERE turf_id = $1 AND date = $2::date AND COALESCE(table_number, 1) = $3 AND is_available = false
  `, [turf.id, date, tbl]);

  for (const r of blockedRes.rows) {
    busyRanges.push({ start: timeToMinutes(r.start_time), end: timeToMinutes(r.end_time) });
  }

  // Fetch active tournament window if any
  const tourneyRes = await pool.query(`
    SELECT is_full_day, daily_start_time, daily_end_time
    FROM tournaments
    WHERE is_active = true
      AND (
        LOWER(sport_type) = LOWER($1)
        OR ($2::int IS NOT NULL AND EXISTS (
          SELECT 1 FROM turfs shared_t
          WHERE shared_t.physical_resource_id = $2::int
            AND LOWER(shared_t.facility_type) = LOWER(tournaments.sport_type)
        ))
      )
      AND $3::date >= start_date::date
      AND $3::date <= end_date::date
    LIMIT 1
  `, [turf.facility_type, turf.physical_resource_id || null, date]);

  if (tourneyRes.rows.length > 0) {
    const tr = tourneyRes.rows[0];
    if (tr.is_full_day) return [];
    busyRanges.push({
      start: timeToMinutes(tr.daily_start_time || '18:00'),
      end: timeToMinutes(tr.daily_end_time || '23:00'),
    });
  }

  const extraHourDiscount = await getExtraHourDiscountAmount();
  const options = [];
  for (let start = openMin; start + dur <= closeMin; start += step) {
    const end = start + dur;
    if (date < todayIST) continue;
    if (date === todayIST && start <= nowMin) continue;

    const overlaps = busyRanges.some((b) => b.start < end && b.end > start);
    if (overlaps) continue;

    const startTime = minutesToTimeStr(start);
    const endTime = minutesToTimeStr(end);
    const breakdown = calculateRangePriceBreakdown(turf, date, startTime, endTime, extraHourDiscount);

    options.push({
      start_time: startTime,
      end_time: endTime,
      price: breakdown.finalPrice,
      regular_price: breakdown.regularPrice,
      multi_hour_discount: breakdown.multiHourDiscount,
      slot_count: breakdown.slotCount,
      is_half_hour: (start % 60) !== 0,
      duration_minutes: dur,
    });
  }

  return options;
}

module.exports = {
  timeToMinutes,
  minutesToTimeStr,
  normalizeTimeStr,
  getExtraHourDiscountAmount,
  calculateRangePrice,
  calculateRangePriceBreakdown,
  hasOverlappingBooking,
  hasAdjacentSameUserBooking,
  findOverlappingTournament,
  findOrCreateBookableSlot,
  getFlexibleStartOptions,
};
