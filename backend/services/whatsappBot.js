const pool = require('../config/db');
const cache = require('../config/cache');
const { normalizeTo10Digits, getAdminNotificationPhones } = require('../utils/phone');
const whatsapp = require('./whatsapp');
const {
  sendTextMessage,
  sendImageMessage,
  sendInteractiveButtons,
  sendInteractiveList,
  markMessageAsRead,
} = whatsapp;
const adminBookingService = require('./adminBookingService');
const receiptOcrService = require('./receiptOcrService');
const bankSmsMatchingService = require('./bankSmsMatchingService');
const loyaltyService = require('./loyaltyService');
const couponService = require('./couponService');
const settingsService = require('./settingsService');
const { getActiveBookingBlockForDate, formatBlockErrorMessage } = require('../utils/bookingWindow');
const {
  getSportMeta,
  getActiveFacilities,
  findFacilityByRef,
  detectSportFromText,
} = require('../utils/sportMeta');
const {
  getFlexibleStartOptions,
  findOrCreateBookableSlot,
  calculateRangePrice,
  getExtraHourDiscountAmount,
  hasOverlappingBooking,
  hasAdjacentSameUserBooking,
  timeToMinutes,
  minutesToTimeStr,
} = require('../utils/slotOverlap');

// In-memory session tracking for WhatsApp booking flow
// Key: phone number -> { state, slotId, turfId, turfName, date, timeStr, price, userName, createdAt }
const userBookingSessions = new Map();
const SESSION_TTL_MS = 20 * 60 * 1000; // 20 minutes reservation hold

function getBookingSession(phone) {
  const session = userBookingSessions.get(phone);
  if (!session) return null;
  if (Date.now() - session.createdAt > SESSION_TTL_MS) {
    userBookingSessions.delete(phone);
    return null;
  }
  return session;
}

function setBookingSession(phone, data) {
  userBookingSessions.set(phone, {
    ...data,
    createdAt: Date.now(),
  });
}

function clearBookingSession(phone) {
  userBookingSessions.delete(phone);
}

// In-memory session tracking for post-match feedback comments
// Key: phone number -> { bookingId, createdAt }
const userFeedbackSessions = new Map();
const FEEDBACK_TTL_MS = 60 * 60 * 1000; // 1 hour comment response window

/**
 * Returns today's date formatted as YYYY-MM-DD in Asia/Kolkata timezone
 */
function getTodayString() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

/**
 * Returns YYYY-MM-DD for a given offset from today in Asia/Kolkata timezone
 */
function getISTDate(offsetDays = 0) {
  const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  now.setDate(now.getDate() + offsetDays);
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Formats YYYY-MM-DD into a human-friendly label (e.g. "Wed, 11 Nov")
 */
function formatDisplayDate(dateStr) {
  if (!dateStr) return '';
  const [y, m, d] = String(dateStr).substring(0, 10).split('-');
  const dateObj = new Date(Number(y), Number(m) - 1, Number(d));
  return dateObj.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

/**
 * Fetches dynamic UPI configuration from database / Redis cache (Cloudinary QR)
 */
async function getLiveUpiSettings() {
  const settings = await settingsService.getLiveSettings();
  return {
    upi_id: settings.upi_id,
    upi_qr_url: settings.upi_qr_url,
  };
}

/**
 * Detects whether the user's message mentions a specific upcoming date/day (e.g. tomorrow, kal, friday)
 */
function parseNaturalDate(text) {
  if (!text) return null;
  const t = text.toLowerCase();
  if (t.includes('tomorrow') || t.includes('kal') || t.includes('udya')) {
    return getISTDate(1);
  }
  if (t.includes('today') || t.includes('aaj')) {
    return getISTDate(0);
  }
  const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  for (let i = 0; i < days.length; i++) {
    if (t.includes(days[i])) {
      const currentDay = now.getDay();
      let diff = i - currentDay;
      if (diff <= 0) diff += 7;
      return getISTDate(diff);
    }
  }
  return null;
}

/**
 * Parses natural time ranges like "2:30 to 3:30", "1:30 - 3:30", "14:30 to 15:30".
 */
function parseNaturalTimeRange(text) {
  if (!text) return null;
  const match = String(text).match(
    /(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?\s*(?:to|-|–)\s*(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?/i
  );
  if (!match) return null;

  const to24hMin = (hStr, mStr, mer, fallbackMer) => {
    let h = parseInt(hStr, 10);
    const m = parseInt(mStr || '0', 10);
    const ap = (mer || fallbackMer || '').toLowerCase();
    if (ap === 'pm' && h < 12) h += 12;
    else if (ap === 'am' && h === 12) h = 0;
    else if (!ap && h >= 1 && h <= 4) h += 12; // Assume afternoon for 1-4 without AM/PM
    return h * 60 + m;
  };

  const endMer = match[6] || match[3] || '';
  const startMin = to24hMin(match[1], match[2], match[3], endMer);
  const endMin = to24hMin(match[4], match[5], match[6], match[3]);
  if (endMin <= startMin || startMin < 0 || endMin > 24 * 60) return null;

  return {
    startTime: minutesToTimeStr(startMin),
    endTime: minutesToTimeStr(endMin),
  };
}

/**
 * Detects whether the user's message mentions a specific session / time band
 * Returns 'morning' | 'afternoon' | 'night' | null
 */
function parseTimeBand(text) {
  if (!text) return null;
  const t = text.toLowerCase();
  if (
    t.includes('morning') ||
    t.includes('sakal') ||
    t.includes('subah') ||
    t.includes('early')
  ) {
    return 'morning';
  }
  if (
    t.includes('afternoon') ||
    t.includes('dupari') ||
    t.includes('dophar') ||
    t.includes('noon')
  ) {
    return 'afternoon';
  }
  if (
    t.includes('night') ||
    t.includes('evening') ||
    t.includes('floodlight') ||
    t.includes('floodlit') ||
    t.includes('ratri') ||
    t.includes('rat') ||
    t.includes('shaam') ||
    t.includes('sandhyakal')
  ) {
    return 'night';
  }
  return null;
}

/**
 * Parses natural time ranges like "2:30 to 3:30", "1:30 - 3:30", "14:30 to 15:30".
 */
function parseNaturalTimeRange(text) {
  if (!text) return null;
  const match = String(text).match(
    /(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?\s*(?:to|-|–)\s*(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?/i
  );
  if (!match) return null;

  const to24hMin = (hStr, mStr, mer, fallbackMer) => {
    let h = parseInt(hStr, 10);
    const m = parseInt(mStr || '0', 10);
    const ap = (mer || fallbackMer || '').toLowerCase();
    if (ap === 'pm' && h < 12) h += 12;
    else if (ap === 'am' && h === 12) h = 0;
    else if (!ap && h >= 1 && h <= 4) h += 12; // Assume afternoon for 1-4 without AM/PM
    return h * 60 + m;
  };

  const endMer = match[6] || match[3] || '';
  const startMin = to24hMin(match[1], match[2], match[3], endMer);
  const endMin = to24hMin(match[4], match[5], match[6], match[3]);
  if (endMin <= startMin || startMin < 0 || endMin > 24 * 60) return null;

  return {
    startTime: minutesToTimeStr(startMin),
    endTime: minutesToTimeStr(endMin),
  };
}

/**
 * Formats 24h time string (e.g. "18:00:00") into 12h time (e.g. "6:00 PM")
 */
function formatTime12h(timeStr) {
  if (!timeStr) return '';
  const [h, m] = timeStr.split(':');
  let hour = parseInt(h, 10);
  const meridiem = hour >= 12 ? 'PM' : 'AM';
  if (hour === 0) hour = 12;
  else if (hour > 12) hour -= 12;
  return `${hour}:${m} ${meridiem}`;
}

/**
 * Formats hour integer (e.g. 5, 23) into clean 12h time (e.g. "5:00 AM", "11:00 PM")
 */
function formatHourNumber(h) {
  const num = parseInt(h, 10);
  if (isNaN(num)) return '5:00 AM';
  if (num === 0 || num === 24) return '12:00 AM';
  if (num === 12) return '12:00 PM';
  if (num < 12) return `${num}:00 AM`;
  return `${num - 12}:00 PM`;
}

/**
 * Checks if a slot time overlaps with tournament active daily window
 */
function isSlotInTournament(slotStart, slotEnd, dStart, dEnd) {
  const sStart = slotStart.slice(0, 5);
  const sEnd = slotEnd.slice(0, 5);
  const tStart = (dStart || '18:00').slice(0, 5);
  const tEnd = (dEnd || '23:00').slice(0, 5);
  if (tStart <= tEnd) {
    return sStart < tEnd && sEnd > tStart;
  } else {
    return sStart >= tStart || sEnd <= tEnd;
  }
}

/**
 * Queries Neon DB for available slots for a specific date and facility (UUID or facility_type)
 * Supports filtering by 3 Time Bands: 'morning', 'afternoon', 'night'
 * Automatically excludes tournament-blocked slots and respects arena/turf closures.
 */
async function getAvailableSlotsForDate(facilityRef = 'cricket', targetDate = null, timeBand = null) {
  try {
    const today = getTodayString();
    const dateToQuery = targetDate || today;
    const isToday = (dateToQuery === today);
    const nowIST = new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour12: false });

    // 1. Resolve active facility by UUID or facility_type
    const turf = await findFacilityByRef(facilityRef);

    if (!turf) {
      return { isClosed: false, slots: [], facilityName: 'Sports Turf', date: dateToQuery, timeBand, counts: { morning: 0, afternoon: 0, night: 0, total: 0 } };
    }

    const sportMeta = getSportMeta(turf);

    // 2. Check if bookings are blocked by a date-range / indefinite block or single-date closure
    const activeBlock = await getActiveBookingBlockForDate(dateToQuery);
    if (activeBlock) {
      return {
        isClosed: true,
        turfId: turf.id,
        facilityType: turf.facility_type,
        sportMeta,
        reason: formatBlockErrorMessage(activeBlock),
        facilityName: sportMeta.displayName,
        slots: [],
        date: dateToQuery,
        timeBand,
        counts: { morning: 0, afternoon: 0, night: 0, total: 0 },
      };
    }

    const closureCheck = await pool.query(
      'SELECT reason FROM arena_closures WHERE date = $1 AND (turf_id IS NULL OR turf_id = $2)',
      [dateToQuery, turf.id]
    );
    if (closureCheck.rows.length > 0) {
      return {
        isClosed: true,
        turfId: turf.id,
        facilityType: turf.facility_type,
        sportMeta,
        reason: closureCheck.rows[0].reason || 'Club closed for maintenance on this date',
        facilityName: sportMeta.displayName,
        slots: [],
        date: dateToQuery,
        timeBand,
        counts: { morning: 0, afternoon: 0, night: 0, total: 0 },
      };
    }

    // 3. Check for active tournament on this date (direct or shared resource turf)
    const tournamentCheck = await pool.query(`
      SELECT name, is_full_day, daily_start_time, daily_end_time 
      FROM tournaments
      WHERE is_active = true
        AND (
          LOWER(sport_type) = LOWER($1)
          OR (
            $2::int IS NOT NULL AND EXISTS (
              SELECT 1 FROM turfs t_shared
              WHERE t_shared.physical_resource_id = $2::int
              AND LOWER(t_shared.facility_type) = LOWER(tournaments.sport_type)
            )
          )
        )
        AND $3 >= start_date::date
        AND $3 <= end_date::date
      ORDER BY created_at DESC
      LIMIT 1
    `, [turf.facility_type, turf.physical_resource_id, dateToQuery]);

    let activeTournament = null;
    if (tournamentCheck.rows.length > 0) {
      activeTournament = tournamentCheck.rows[0];
      if (activeTournament.is_full_day) {
        return {
          isClosed: true,
          isTournament: true,
          turfId: turf.id,
          facilityType: turf.facility_type,
          sportMeta,
          tournamentName: activeTournament.name,
          reason: `Turf is reserved for the whole day for "${activeTournament.name}"`,
          facilityName: sportMeta.displayName,
          slots: [],
          date: dateToQuery,
          timeBand,
          counts: { morning: 0, afternoon: 0, night: 0, total: 0 },
        };
      }
    }

    // 4. Generate available :00 and :30 1-hour windows using true time-overlap engine
    const allOptions = await getFlexibleStartOptions({
      turf,
      date: dateToQuery,
      durationMinutes: 60,
      intervalMinutes: 30,
      tableNumber: 1,
    });

    const rawSlots = allOptions.map((opt) => {
      const startHHmm = opt.start_time.slice(0, 5).replace(':', '');
      const endHHmm = opt.end_time.slice(0, 5).replace(':', '');
      const timeLabel = `${formatTime12h(opt.start_time)} - ${formatTime12h(opt.end_time)}`;
      return {
        id: `${dateToQuery}_${turf.id}_${startHHmm}_${endHHmm}`,
        rangeId: `${dateToQuery}_${turf.id}_${startHHmm}_${endHHmm}`,
        start_time: opt.start_time,
        end_time: opt.end_time,
        price: opt.price,
        timeLabel,
        label: `${timeLabel} (₹${opt.price})`,
      };
    });

    const morningCount = rawSlots.filter((s) => s.start_time < '12:00:00').length;
    const afternoonCount = rawSlots.filter((s) => s.start_time >= '12:00:00' && s.start_time < '18:00:00').length;
    const nightCount = rawSlots.filter((s) => s.start_time >= '18:00:00').length;

    let formattedSlots = rawSlots;
    if (timeBand === 'morning') {
      formattedSlots = rawSlots.filter((s) => s.start_time < '12:00:00');
    } else if (timeBand === 'afternoon') {
      formattedSlots = rawSlots.filter((s) => s.start_time >= '12:00:00' && s.start_time < '18:00:00');
    } else if (timeBand === 'night') {
      formattedSlots = rawSlots.filter((s) => s.start_time >= '18:00:00');
    }

    // Dynamic weekend vs weekday pricing
    const queryDay = new Date(dateToQuery).getDay();
    const isWeekend = queryDay === 0 || queryDay === 6;
    const dayPrice = Math.round(Number(isWeekend ? (turf.weekend_day_price || 700) : (turf.weekday_day_price || 700)));
    const nightPrice = Math.round(Number(isWeekend ? (turf.weekend_night_price || 1000) : (turf.weekday_night_price || 900)));

    return {
      isClosed: false,
      turfId: turf.id,
      facilityType: turf.facility_type,
      pricingModel: turf.pricing_model || 'slot',
      sportMeta,
      date: dateToQuery,
      isToday,
      timeBand,
      facilityName: sportMeta.displayName,
      activeTournament,
      dayPrice,
      nightPrice,
      openingHour: turf.opening_hour || 5,
      closingHour: turf.closing_hour || 23,
      slots: formattedSlots,
      counts: {
        morning: morningCount,
        afternoon: afternoonCount,
        night: nightCount,
        total: formattedSlots.length,
      },
    };
  } catch (err) {
    console.error('Error fetching available slots for date:', err.message);
    return { isClosed: false, slots: [], error: true, date: targetDate, timeBand, counts: { morning: 0, afternoon: 0, night: 0, total: 0 } };
  }
}

/**
 * Backward compatibility wrapper for today's slots
 */
function getTodayAvailableSlots(facilityRef = 'cricket') {
  return getAvailableSlotsForDate(facilityRef, getTodayString());
}

/**
 * Resolves sport metadata for a facility reference (UUID or facility_type).
 */
async function resolveFacilityMeta(facilityRef = 'cricket') {
  const turf = await findFacilityByRef(facilityRef);
  const meta = getSportMeta(turf || facilityRef);
  return {
    turf,
    meta,
    refId: turf?.id || facilityRef,
  };
}

/**
 * Builds up to 3 WhatsApp reply buttons dynamically for active sports.
 * Uses direct sport buttons when <= 2 sports fit; otherwise uses a single 'Book a Sport' button
 * that opens the interactive multi-sport list menu (supporting up to 10 sports).
 */
function buildSportActionButtons(facilities = [], options = {}) {
  const {
    includePricing = false,
    includeLocation = false,
    includeStaff = false,
    excludeTurfId = null,
    bookButtonTitle = '🏟️ Book a Sport',
  } = options;

  const candidateSports = excludeTurfId
    ? facilities.filter((f) => f.id !== excludeTurfId)
    : facilities;

  const secondary = [];
  if (includePricing) secondary.push({ id: 'BTN_PRICING', title: '💰 Pricing & Rates' });
  if (includeLocation) secondary.push({ id: 'BTN_LOCATION', title: '📍 Directions' });
  if (includeStaff) secondary.push({ id: 'BTN_STAFF', title: '👤 Talk to Desk' });

  const maxDirectSports = 3 - secondary.length;
  const buttons = [];

  if (candidateSports.length > 0 && candidateSports.length <= maxDirectSports) {
    for (const f of candidateSports) {
      const m = getSportMeta(f);
      const label = `${m.emoji} ${m.name}`;
      buttons.push({
        id: `SPORT_${f.id}`,
        title: label.length <= 20 ? label : m.name.slice(0, 20),
      });
    }
  } else if (candidateSports.length > 0) {
    buttons.push({
      id: 'BTN_CHOOSE_SPORT',
      title: bookButtonTitle.slice(0, 20),
    });
  }

  for (const btn of secondary) {
    if (buttons.length < 3) buttons.push(btn);
  }

  return buttons.slice(0, 3);
}

/**
 * Returns a single button to switch to another sport (direct sport if 1 other, list menu if 2+).
 */
function buildOtherSportButton(facilities = [], excludeTurfId = null) {
  const others = excludeTurfId ? facilities.filter((f) => f.id !== excludeTurfId) : facilities;
  if (others.length === 0) return null;
  if (others.length === 1) {
    const m = getSportMeta(others[0]);
    const label = `${m.emoji} Check ${m.name}`;
    return {
      id: `SPORT_${others[0].id}`,
      title: label.length <= 20 ? label : `${m.emoji} ${m.name}`.slice(0, 20),
    };
  }
  return { id: 'BTN_CHOOSE_SPORT', title: '🏟️ Other Sports' };
}

/**
 * Sends an interactive list menu of all currently active sports/facilities.
 */
async function sendSportSelectionMenu({
  to,
  facilities = null,
  headerText = '🏟️ Choose a Sport',
  bodyText = null,
}) {
  const activeSports = facilities || await getActiveFacilities();
  if (!activeSports.length) {
    return sendInteractiveButtons({
      to,
      headerText: 'Sports Unavailable',
      bodyText: 'All sports facilities are currently paused. Please reach out to our club desk for assistance.',
      buttons: [{ id: 'BTN_STAFF', title: '👤 Talk to Desk' }],
    });
  }

  const rows = activeSports.slice(0, 10).map((f) => {
    const m = getSportMeta(f);
    const dayRate = Math.round(Number(f.weekday_day_price || 700));
    const description = f.pricing_model === 'hourly'
      ? `₹${dayRate}/hr • ${f.table_count || 1} Table(s) • Tap to book`
      : `From ₹${dayRate}/hr • Tap to view live slots`;
    return {
      id: `SPORT_${f.id}`,
      title: `${m.emoji} ${m.name}`.substring(0, 24),
      description: description.substring(0, 72),
    };
  });

  return sendInteractiveList({
    to,
    headerText,
    bodyText: bodyText || 'Select a sport below to view live available slots and book instantly:',
    buttonTitle: '🏟️ Choose Sport',
    sections: [{ title: 'Active Sports Facilities', rows }],
    footerText: 'Shri Trimurti Fitness Club',
  });
}

/**
 * Sends a 3-button date selection prompt (Today, Tomorrow, Next 7 Days)
 */
async function sendDatePickerPrompt({ to, facilityType = 'cricket' }) {
  const { meta, refId } = await resolveFacilityMeta(facilityType);
  const sportEmoji = meta.emoji;
  const sportName = meta.displayName;

  const todayStr = getISTDate(0);
  const tomorrowStr = getISTDate(1);
  const todayLabel = formatDisplayDate(todayStr).split(', ')[1] || 'Today';
  const tomorrowLabel = formatDisplayDate(tomorrowStr).split(', ')[1] || 'Tomorrow';

  const todayBtn = (`📅 Today (${todayLabel})`).length <= 20 ? `📅 Today (${todayLabel})` : '📅 Today';
  const tomorrowBtn = (`📅 Tomorrow (${tomorrowLabel})`).length <= 20 ? `📅 Tomorrow (${tomorrowLabel})` : '📅 Tomorrow';

  return sendInteractiveButtons({
    to,
    headerText: `${sportEmoji} ${sportName}`.substring(0, 60),
    bodyText: `Which date would you like to book for *${sportName}*?\n\nChoose *Today*, *Tomorrow*, or browse upcoming dates:`,
    buttons: [
      { id: `DATE_${todayStr}_${refId}`, title: todayBtn },
      { id: `DATE_${tomorrowStr}_${refId}`, title: tomorrowBtn },
      { id: `DATE_PICKER_${refId}`, title: '🗓️ Next 7 Days' },
    ],
  });
}

/**
 * Sends a WhatsApp List Menu showing the upcoming 7 calendar days
 */
async function sendDateListMenu({ to, facilityType = 'cricket' }) {
  const { meta, refId } = await resolveFacilityMeta(facilityType);
  const sportEmoji = meta.emoji;
  const sportName = meta.displayName;

  const rows = [];
  for (let i = 0; i < 7; i++) {
    const dStr = getISTDate(i);
    const dLabel = formatDisplayDate(dStr);
    const prefix = i === 0 ? 'Today • ' : i === 1 ? 'Tomorrow • ' : '';
    rows.push({
      id: `DATE_${dStr}_${refId}`,
      title: `${prefix}${dLabel}`.substring(0, 24),
      description: `View available ${sportName} slots`.substring(0, 72),
    });
  }

  const sections = [
    {
      title: 'Upcoming 7 Days',
      rows,
    },
  ];

  return sendInteractiveList({
    to,
    headerText: `${sportEmoji} ${sportName} Dates`.substring(0, 60),
    bodyText: `Select any of the upcoming 7 days to view live available slots for *${sportName}*:`,
    buttonTitle: '📅 Choose Date',
    sections,
    footerText: 'Shri Trimurti Fitness Club',
  });
}

/**
 * Unified helper to route a sport selection (button, list row, or text intent)
 * into direct slots (if date/session provided) or the date picker prompt.
 */
async function sendSlotsForFacility({ to, facilityRef, naturalDate = null, timeBand = null, timeRange = null, userName = '' }) {
  if (timeRange) {
    const targetDate = naturalDate || getTodayString();
    const { turf } = await resolveFacilityMeta(facilityRef);
    if (turf) {
      const resolved = await findOrCreateBookableSlot(pool, {
        turfId: turf.id,
        date: targetDate,
        startTime: timeRange.startTime,
        endTime: timeRange.endTime,
        tableNumber: 1,
        isManual: false,
      });
      if (resolved.error) {
        return sendInteractiveButtons({
          to,
          headerText: 'Time Slot Unavailable',
          bodyText: `⚠️ ${resolved.error}\n\nPlease browse other available slots below:`,
          buttons: [
            { id: `DATE_${targetDate}_${turf.id}`, title: '🗓️ Check Open Slots' },
            { id: 'BTN_STAFF', title: '👤 Talk to Desk' },
          ],
        });
      }
      return initiateSlotBooking({ from: to, slotId: resolved.slot.id, userName });
    }
  }

  if (naturalDate && timeBand) {
    const result = await getAvailableSlotsForDate(facilityRef, naturalDate, timeBand);
    return sendSlotsListMenu({ to, facilityType: result.turfId || facilityRef, date: naturalDate, timeBand, result });
  }

  if (naturalDate) {
    const result = await getAvailableSlotsForDate(facilityRef, naturalDate, null);
    if (result.isClosed) {
      return sendSlotsListMenu({ to, facilityType: result.turfId || facilityRef, date: naturalDate, timeBand: null, result });
    }
    if (result.slots.length > 10) {
      return sendTimeBandPrompt({ to, facilityType: result.turfId || facilityRef, date: naturalDate, counts: result.counts, result });
    }
    return sendSlotsListMenu({ to, facilityType: result.turfId || facilityRef, date: naturalDate, timeBand: null, result });
  }

  if (timeBand) {
    const today = getTodayString();
    const result = await getAvailableSlotsForDate(facilityRef, today, timeBand);
    return sendSlotsListMenu({ to, facilityType: result.turfId || facilityRef, date: today, timeBand, result });
  }

  return sendDatePickerPrompt({ to, facilityType: facilityRef });
}

/**
 * Fetches dynamic turf pricing, amenities, and operating hours from Neon DB
 */
async function getDynamicFacilityDetails() {
  try {
    const res = await pool.query(`
      SELECT id, name, facility_type, pricing_model, table_count, opening_hour, closing_hour, 
             weekday_day_price, weekday_night_price, weekend_day_price, weekend_night_price 
      FROM turfs 
      WHERE is_active = true 
      ORDER BY created_at ASC, name ASC
    `);

    let settingsHours = null;
    try {
      const sRes = await pool.query('SELECT working_hours FROM settings LIMIT 1');
      if (sRes.rows.length > 0 && sRes.rows[0].working_hours) {
        settingsHours = sRes.rows[0].working_hours;
      }
    } catch {
      // Ignore if settings table not present
    }

    const turfs = res.rows;
    let minOpen = 5;
    let maxClose = 23;

    if (turfs.length > 0) {
      const openHours = turfs.map((t) => Number(t.opening_hour)).filter((h) => !isNaN(h));
      const closeHours = turfs.map((t) => Number(t.closing_hour)).filter((h) => !isNaN(h));
      if (openHours.length > 0) minOpen = Math.min(...openHours);
      if (closeHours.length > 0) maxClose = Math.max(...closeHours);
    }

    const openStr = formatHourNumber(minOpen);
    const closeStr = formatHourNumber(maxClose);
    const operatingHoursStr = settingsHours || `Mon - Sun: ${openStr} - ${closeStr}`;

    return {
      turfs,
      minOpen,
      maxClose,
      operatingHoursStr,
      openStr,
      closeStr,
    };
  } catch (err) {
    console.error('Error fetching facility details:', err.message);
    return {
      turfs: [],
      minOpen: 5,
      maxClose: 23,
      operatingHoursStr: 'Mon - Sun: 5:00 AM - 11:00 PM',
      openStr: '5:00 AM',
      closeStr: '11:00 PM',
    };
  }
}

/**
 * Sends a 3-button Time Band prompt:
 * 1. 🌙 Night (6:00 PM to closingHour)
 * 2. ☀️ Morning (openingHour to 12:00 PM)
 * 3. ⛅ Afternoon (12:00 PM to 6:00 PM)
 */
async function sendTimeBandPrompt({ to, facilityType = 'cricket', date, counts = null, result = null }) {
  const resolved = result?.sportMeta
    ? { meta: result.sportMeta, refId: result.turfId || facilityType }
    : await resolveFacilityMeta(facilityType);
  const { meta, refId } = resolved;
  const sportEmoji = meta.emoji;
  const sportName = meta.displayName;
  const todayIST = getTodayString();
  const tomorrowIST = getISTDate(1);
  const dateFormatted = formatDisplayDate(date);
  const dateLabel = date === todayIST ? `Today (${dateFormatted})` : date === tomorrowIST ? `Tomorrow (${dateFormatted})` : dateFormatted;

  const mCount = counts ? counts.morning : (result ? result.counts.morning : 6);
  const aCount = counts ? counts.afternoon : (result ? result.counts.afternoon : 6);
  const nCount = counts ? counts.night : (result ? result.counts.night : 6);

  const dayPrice = result?.dayPrice || 700;
  const nightPrice = result?.nightPrice || 900;
  const openStr = formatHourNumber(result?.openingHour || 5);
  const closeStr = formatHourNumber(result?.closingHour || 23);
  const activeTournament = result?.activeTournament || null;

  const buttons = [];
  // Night first as prime-time
  if (nCount > 0) {
    buttons.push({ id: `BAND_${date}_${refId}_night`, title: '🌙 Night (6-11)' });
  }
  if (mCount > 0) {
    buttons.push({ id: `BAND_${date}_${refId}_morning`, title: `☀️ Morning (${openStr.replace(':00', '')}-12)` });
  }
  if (aCount > 0) {
    buttons.push({ id: `BAND_${date}_${refId}_afternoon`, title: '⛅ Afternoon (12-6)' });
  }

  if (buttons.length === 0) {
    buttons.push({ id: `DATE_PICKER_${refId}`, title: '🗓️ Pick Another Date' });
  } else if (buttons.length < 3) {
    buttons.push({ id: `DATE_PICKER_${refId}`, title: '🗓️ Other Date' });
  }

  let tournamentAlert = '';
  if (activeTournament) {
    const tStart = formatTime12h(activeTournament.daily_start_time || '18:00');
    const tEnd = formatTime12h(activeTournament.daily_end_time || '23:00');
    tournamentAlert = `\n🏆 *Tournament Alert:* Matches for _${activeTournament.name}_ run *${tStart} - ${tEnd}*. Other session slots are open!\n`;
  }

  const bodyText =
`Which match session would you like to book for *${sportName}* on *${dateLabel}*?
${tournamentAlert}
🌙 *Floodlit Night (6:00 PM - ${closeStr}):* ${nCount > 0 ? `${nCount} open (₹${nightPrice}/hr)` : activeTournament ? '🏆 Reserved for Tournament' : 'Booked Full'}
☀️ *Morning (${openStr} - 12:00 PM):* ${mCount > 0 ? `${mCount} open (₹${dayPrice}/hr)` : 'Booked Full'}
⛅ *Afternoon (12:00 PM - 6:00 PM):* ${aCount > 0 ? `${aCount} open (₹${dayPrice}/hr)` : 'Booked Full'}

👇 *Tap a session below to view live slots:*`;

  return sendInteractiveButtons({
    to,
    headerText: `${sportEmoji} ${sportName} Sessions`.substring(0, 60),
    bodyText,
    buttons: buttons.slice(0, 3),
  });
}

/**
 * Sends an interactive list menu displaying available slots for the selected date and time band
 */
async function sendSlotsListMenu({ to, facilityType = 'cricket', date, timeBand = null, result, page = 1 }) {
  const resolved = result?.sportMeta
    ? { meta: result.sportMeta, refId: result.turfId || facilityType }
    : await resolveFacilityMeta(facilityType);
  const { meta, refId } = resolved;
  const sportEmoji = meta.emoji;
  const sportName = meta.displayName;
  const todayIST = getTodayString();
  const tomorrowIST = getISTDate(1);
  const dateFormatted = formatDisplayDate(date);
  const dateLabel = date === todayIST ? `Today (${dateFormatted})` : date === tomorrowIST ? `Tomorrow (${dateFormatted})` : dateFormatted;

  const openStr = formatHourNumber(result?.openingHour || 5);
  const closeStr = formatHourNumber(result?.closingHour || 23);

  const bandHeaders = {
    morning: `☀️ Morning (${openStr} - 12:00 PM)`,
    afternoon: `⛅ Afternoon (12:00 PM - 6:00 PM)`,
    night: `🌙 Floodlit Night (6:00 PM - ${closeStr})`,
  };
  const sessionLabel = timeBand && bandHeaders[timeBand] ? ` • ${bandHeaders[timeBand]}` : '';

  if (result.isClosed) {
    const activeSports = await getActiveFacilities();
    const otherSportBtn = buildOtherSportButton(activeSports, refId);
    const closedButtons = [
      { id: `DATE_PICKER_${refId}`, title: '🗓️ Pick Another Date' },
      ...(otherSportBtn ? [otherSportBtn] : []),
      { id: 'BTN_STAFF', title: '👤 Talk to Desk' },
    ];

    if (result.isTournament) {
      return sendInteractiveButtons({
        to,
        headerText: 'Tournament Match Day',
        bodyText: `🏆 *${result.tournamentName}*\n\n${sportName} is reserved for the entire day on *${dateLabel}* for tournament matches.\n\nYou are welcome to visit the club to watch the matches! Would you like to check another date or sport?`,
        buttons: closedButtons,
      });
    }

    return sendInteractiveButtons({
      to,
      headerText: `${sportName} Closed`.substring(0, 60),
      bodyText: `⚠️ *Update for ${dateLabel}:*\n${result.reason}\n\nWould you like to check another date or speak with our desk staff?`,
      buttons: closedButtons,
    });
  }

  if (!result.slots || result.slots.length === 0) {
    if (result.activeTournament && timeBand === 'night') {
      return sendInteractiveButtons({
        to,
        headerText: 'Tournament Session',
        bodyText: `🏆 Evening slots on *${dateLabel}* are reserved for *${result.activeTournament.name}* (${formatTime12h(result.activeTournament.daily_start_time || '18:00')} - ${formatTime12h(result.activeTournament.daily_end_time || '23:00')}).\n\nMorning and afternoon slots are open for regular bookings!`,
        buttons: [
          { id: `SESSION_PICKER_${date}_${refId}`, title: '☀️ Other Sessions' },
          { id: `DATE_PICKER_${refId}`, title: '🗓️ Pick Another Date' },
          { id: 'BTN_STAFF', title: '👤 Talk to Desk' },
        ],
      });
    }

    return sendInteractiveButtons({
      to,
      headerText: `${sportEmoji} ${sportName}`.substring(0, 60),
      bodyText:
        `All slots for *${dateLabel}${sessionLabel}* are currently booked or have passed!\n\nWould you like to check other sessions or pick another date?`,
      buttons: [
        { id: `SESSION_PICKER_${date}_${refId}`, title: '⏰ Other Sessions' },
        { id: `DATE_PICKER_${refId}`, title: '🗓️ Other Date' },
        { id: 'BTN_STAFF', title: '👤 Talk to Desk' },
      ],
    });
  }

  const allSlots = result.slots;
  const totalSlots = allSlots.length;
  const currentPage = Math.max(1, Number(page) || 1);

  let pageSlots = [];
  let hasPrev = false;
  let hasNext = false;

  if (totalSlots <= 10) {
    pageSlots = allSlots;
  } else {
    // Reserve up to 1-2 rows for Prev / Next pagination so total rows is strictly <= 10 (Meta Cloud API limit)
    const firstPageSize = 9;
    if (currentPage === 1) {
      pageSlots = allSlots.slice(0, firstPageSize);
      hasNext = totalSlots > firstPageSize;
    } else {
      hasPrev = true;
      const startIdx = firstPageSize + (currentPage - 2) * 8;
      const remainingAfterStart = totalSlots - startIdx;
      if (remainingAfterStart <= 9) {
        pageSlots = allSlots.slice(startIdx, startIdx + 9);
        hasNext = false;
      } else {
        pageSlots = allSlots.slice(startIdx, startIdx + 8);
        hasNext = true;
      }
    }
  }

  const slotsList = pageSlots
    .map((s) => `• *${s.timeLabel}* (₹${s.price})`)
    .join('\n');

  const rows = pageSlots.map((s) => ({
    id: s.rangeId ? `BOOK_RANGE_${s.rangeId}` : `BOOK_SLOT_${s.id}`,
    title: s.timeLabel.substring(0, 24),
    description: `₹${s.price} • Tap to Book (1 hr or extend)`,
  }));

  const bandKey = timeBand || 'all';
  if (hasPrev) {
    rows.push({
      id: `SLOT_PAGE_${date}_${refId}_${bandKey}_${currentPage - 1}`,
      title: `⬅️ Previous Slots`,
      description: `Go back to page ${currentPage - 1}`,
    });
  }
  if (hasNext) {
    rows.push({
      id: `SLOT_PAGE_${date}_${refId}_${bandKey}_${currentPage + 1}`,
      title: `➡️ More Slots (Page ${currentPage + 1})`,
      description: `View remaining available slots`,
    });
  }

  const sectionTitle = (timeBand && bandHeaders[timeBand])
    ? bandHeaders[timeBand].substring(0, 24)
    : `${dateLabel} Slots`.substring(0, 24);

  const sections = [
    {
      title: sectionTitle,
      rows,
    },
  ];

  const pageLabel = totalSlots > 10 ? ` (Page ${currentPage} • ${totalSlots} open)` : '';

  return sendInteractiveList({
    to,
    headerText: `${sportEmoji} ${sportName}`.substring(0, 60),
    bodyText:
`*AVAILABLE ${sportName.toUpperCase()} SLOTS FOR ${dateLabel.toUpperCase()}${pageLabel}:*
${timeBand && bandHeaders[timeBand] ? `📌 Session: *${bandHeaders[timeBand]}*\n` : ''}
${slotsList}

👉 *Tap "Choose Slot" below to reserve (supports :00 & :30 times):*`,
    buttonTitle: '📅 Choose Slot',
    sections,
    footerText: 'Shri Trimurti Fitness Club',
  });
}

/**
 * Initiates the Slot Booking & UPI QR Payment flow
 */
async function initiateSlotBooking({ from, slotId, userName = '' }) {
  try {
    const slotRes = await pool.query(`
      SELECT s.id, s.turf_id, s.date, s.start_time, s.end_time, s.price, s.is_available,
             t.name as turf_name, t.facility_type, t.physical_resource_id
      FROM slots s
      JOIN turfs t ON s.turf_id = t.id
      WHERE s.id = $1
    `, [slotId]);

    if (slotRes.rows.length === 0) {
      return sendTextMessage({
        to: from,
        text: '⚠️ Selected slot could not be found. Please check available slots again.',
      });
    }

    const slot = slotRes.rows[0];

    // Ensure slot is not in the past
    const todayIST = getTodayString();
    const nowIST = new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour12: false });
    const slotDateStr = typeof slot.date === 'string'
      ? slot.date.substring(0, 10)
      : new Date(slot.date).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

    if (slotDateStr < todayIST || (slotDateStr === todayIST && slot.start_time <= nowIST)) {
      return sendTextMessage({
        to: from,
        text: `⚠️ Slot ${formatTime12h(slot.start_time)} on ${slotDateStr} has already passed. Please choose an upcoming slot!`,
      });
    }

    // Ensure slot doesn't overlap any active booking (same turf or shared physical resource)
    const conflict = await pool.query(`
      SELECT b.id FROM bookings b
      JOIN slots sc ON b.slot_id = sc.id
      JOIN turfs tc ON sc.turf_id = tc.id
      WHERE b.status NOT IN ('cancelled', 'rejected')
      AND sc.date = $1
      AND sc.start_time < $3::time
      AND sc.end_time > $2::time
      AND (sc.turf_id = $4 OR ($5::int IS NOT NULL AND tc.physical_resource_id = $5::int))
    `, [slot.date, slot.start_time, slot.end_time, slot.turf_id, slot.physical_resource_id || null]);

    if (conflict.rows.length > 0) {
      const activeSports = await getActiveFacilities();
      return sendInteractiveButtons({
        to: from,
        headerText: 'Slot Already Reserved',
        bodyText: `⚠️ The ${formatTime12h(slot.start_time)} - ${formatTime12h(slot.end_time)} slot was just booked by another player.\n\nWould you like to check remaining slots?`,
        buttons: buildSportActionButtons(activeSports, { includeStaff: true }),
      });
    }

    // Check if bookings are blocked by a date-range / indefinite block
    const activeBlock = await getActiveBookingBlockForDate(slotDateStr);
    if (activeBlock) {
      return sendTextMessage({
        to: from,
        text: `⚠️ ${formatBlockErrorMessage(activeBlock)}`,
      });
    }

    // Check if turf is closed on this date
    const closureCheck = await pool.query(
      'SELECT reason FROM arena_closures WHERE date = $1 AND (turf_id IS NULL OR turf_id = $2)',
      [slot.date, slot.turf_id]
    );
    if (closureCheck.rows.length > 0) {
      return sendTextMessage({
        to: from,
        text: `⚠️ The turf is closed on ${slotDateStr}: ${closureCheck.rows[0].reason || 'Club maintenance'}. Please pick another date!`,
      });
    }

    // Check if slot overlaps with an active tournament
    const tournamentCheck = await pool.query(`
      SELECT name, is_full_day, daily_start_time, daily_end_time 
      FROM tournaments
      WHERE is_active = true
        AND (
          LOWER(sport_type) = LOWER($1)
          OR (
            $2::int IS NOT NULL AND EXISTS (
              SELECT 1 FROM turfs t_shared
              WHERE t_shared.physical_resource_id = $2::int
              AND LOWER(t_shared.facility_type) = LOWER(tournaments.sport_type)
            )
          )
        )
        AND $3 >= start_date::date
        AND $3 <= end_date::date
      ORDER BY created_at DESC
      LIMIT 1
    `, [slot.facility_type, slot.physical_resource_id, slotDateStr]);

    if (tournamentCheck.rows.length > 0) {
      const tMatch = tournamentCheck.rows[0];
      const isBlocked = tMatch.is_full_day || isSlotInTournament(slot.start_time, slot.end_time, tMatch.daily_start_time, tMatch.daily_end_time);
      if (isBlocked) {
        return sendInteractiveButtons({
          to: from,
          headerText: 'Slot Reserved for Tournament',
          bodyText: `🏆 The ${formatTime12h(slot.start_time)} - ${formatTime12h(slot.end_time)} slot is reserved for *${tMatch.name}*.\n\nWould you like to check remaining slots?`,
          buttons: [
            { id: `DATE_${slotDateStr}_${slot.facility_type}`, title: '🗓️ Check Other Slots' },
            { id: `DATE_PICKER_${slot.facility_type}`, title: '🗓️ Pick Another Date' },
            { id: 'BTN_STAFF', title: '👤 Talk to Desk' },
          ],
        });
      }
    }

    let price = Number(slot.price) || 800;
    const slotDurationMins = Math.max(60, timeToMinutes(slot.end_time) - timeToMinutes(slot.start_time));
    const slotCount = Math.max(1, Math.floor(slotDurationMins / 60));

    const hasAdjacent = await hasAdjacentSameUserBooking(pool, {
      customerPhone: from,
      turfId: slot.turf_id,
      physicalResourceId: slot.physical_resource_id,
      date: slotDateStr,
      startTime: slot.start_time,
      endTime: slot.end_time,
      tableNumber: 1,
    });
    if (hasAdjacent && slotDurationMins >= 60) {
      const extraHourDiscount = await getExtraHourDiscountAmount();
      price = Math.max(300, price - extraHourDiscount);
    }
    const baseTurf = slot.turf_name || (slot.facility_type === 'football' ? 'Football' : 'Cricket');
    const turfName = baseTurf.toLowerCase().includes('turf') ? baseTurf : `${baseTurf} Turf`;
    const timeStr = `${formatTime12h(slot.start_time)} - ${formatTime12h(slot.end_time)}`;
    const displayDate = formatDisplayDate(slotDateStr) || slotDateStr;

    // Check loyalty status for player (Only show chip if spendable coins are ready to use now)
    let loyaltyNote = '';
    let hasSpendableCoins = false;
    let maxCoinsUsable = 0;
    try {
      const loyaltyStatus = await loyaltyService.getWalletStatus(from);
      if (loyaltyStatus && loyaltyStatus.loyalty_enabled && loyaltyStatus.spendable_balance > 0) {
        hasSpendableCoins = true;
        // Respect 300 price floor
        maxCoinsUsable = Math.min(loyaltyStatus.spendable_balance, Math.max(0, price - 300));
        const discountInr = maxCoinsUsable * (loyaltyStatus.coin_value_inr || 1.0);
        if (maxCoinsUsable > 0) {
          loyaltyNote = `\n\n🪙 *Trimurti Coins:* You have ${loyaltyStatus.spendable_balance} Coins (₹${discountInr} OFF) — Tap '🪙 Use Coins' below`;
        }
      }
    } catch (lErr) {
      console.error('[LOYALTY CHECK IN BOOKING ERROR]', lErr.message);
    }

    // Check available coupon offers for player (Dynamic from couponService)
    let promoNote = '';
    try {
      const offerResult = await couponService.getAvailableOffersForPhone({ phone: from, amount: price });
      if (offerResult.offers && offerResult.offers.length > 0) {
        const topOffer = offerResult.offers[0];
        const discStr = topOffer.discount_type === 'percent'
          ? `${topOffer.discount_value}% OFF`
          : `₹${topOffer.discount_value} OFF`;
        promoNote = `\n\n🎉 *Offer:* Reply *${topOffer.code}* (or VIP code) for *${discStr}*!`;
      }
    } catch (cErr) {
      console.error('[COUPON CHECK IN BOOKING ERROR]', cErr.message);
    }

    // Save active session
    setBookingSession(from, {
      state: 'AWAITING_PAYMENT',
      slotId: slot.id,
      turfId: slot.turf_id,
      turfName,
      date: slotDateStr,
      timeStr,
      price,
      originalPrice: price,
      slotCount,
      durationMinutes: slotDurationMins,
      couponCode: null,
      couponDiscount: 0,
      couponId: null,
      coinsRedeemed: 0,
      coinsDiscountAmount: 0,
      userName: userName || '',
    });

    const { upi_id: upiId, upi_qr_url: qrUrl } = await getLiveUpiSettings();
    const upiPayLink = `upi://pay?pa=${upiId}&am=${price}&pn=Trimurti`;

    // 1. Send the Cloudinary-hosted UPI QR code image
    await sendImageMessage({
      to: from,
      imageUrl: qrUrl,
      caption: `📲 Scan to Pay ₹${price} for ${turfName}\n⏰ Slot: ${timeStr} (${displayDate})`,
    });

    // 2. Send clean, single-screen mobile-optimized payment instructions
    const paymentInstructions =
`📋 *SLOT RESERVED (15 MINS)*
🏟️ *Turf:* ${turfName}
📅 *Date:* ${displayDate}
⏰ *Time:* ${timeStr}
💰 *Amount Due:* *₹${price}*${promoNote}${loyaltyNote}

📲 *1-Tap Pay:* ${upiPayLink}
👉 *UPI ID:* \`${upiId}\`

⚡ *To Confirm:* Reply with *last 4 digits of UPI Ref ID* (e.g. \`8901\`) or send payment screenshot.`;

    const paymentButtons = [];
    if (hasSpendableCoins && maxCoinsUsable > 0) {
      paymentButtons.push({ id: 'BTN_USE_LOYALTY_COINS', title: `🪙 Use ${maxCoinsUsable} Coins` });
    }
    paymentButtons.push({ id: 'BTN_CANCEL_BOOKING', title: '❌ Cancel Booking' });
    paymentButtons.push({ id: 'BTN_STAFF', title: '👤 Talk to Desk' });

    return sendInteractiveButtons({
      to: from,
      headerText: 'Payment Details',
      bodyText: paymentInstructions,
      buttons: paymentButtons,
    });
  } catch (err) {
    console.error('[INITIATE BOOKING ERROR]', err);
    return sendTextMessage({
      to: from,
      text: '⚠️ Something went wrong while reserving the slot. Please try again or call +91 9595153006.',
    });
  }
}

/**
 * Handles UTR Number submission and creates the pending booking in Neon DB
 */
async function handleUtrSubmission({ from, utr, session, io, userName = '' }) {
  try {
    const cleanUtr = String(utr).trim();

    if (cleanUtr.length < 4) {
      return sendTextMessage({
        to: from,
        text: '⚠️ Please enter at least the *last 4 digits* of your UPI Ref ID (found on your payment receipt in GPay, PhonePe, or Paytm).',
      });
    }

    // Check duplicate UTR across all time (4-digit suffix collision or exact 12-digit match)
    const dupBotQuery = cleanUtr.length < 10
      ? "SELECT id FROM bookings WHERE (utr_number = $1 OR utr_number LIKE '%' || $1) AND status NOT IN ('cancelled', 'rejected')"
      : "SELECT id FROM bookings WHERE utr_number = $1 AND status NOT IN ('cancelled', 'rejected')";

    const dupRes = await pool.query(dupBotQuery, [cleanUtr]);
    if (dupRes.rows.length > 0) {
      if (cleanUtr.length < 10) {
        // Player entered only 4 digits and it collided with an older booking
        return sendTextMessage({
          to: from,
          text: `⚠️ The 4-digit reference (*${cleanUtr}*) was previously used for another booking in our records.\n\nTo verify your new transaction, please reply here with your *full 12-digit UPI Ref ID* from your payment receipt (e.g. \`43128901${cleanUtr}\`).\n\n*(Or upload your payment screenshot)*`,
        });
      }

      return sendInteractiveButtons({
        to: from,
        headerText: 'Duplicate UPI Ref ID',
        bodyText: `⚠️ The 12-digit UPI Ref ID (*${cleanUtr}*) has already been verified for another booking.\n\nPlease check your receipt or contact our desk if this is an error.`,
        buttons: [
          { id: 'BTN_STAFF', title: '👤 Call Staff' },
          { id: 'BTN_CANCEL_BOOKING', title: '❌ Cancel' },
        ],
      });
    }

    // Double-check slot is still free
    const conflictRes = await pool.query(`
      SELECT b.id FROM bookings b
      JOIN slots sc ON b.slot_id = sc.id
      JOIN turfs tc ON sc.turf_id = tc.id
      WHERE b.status NOT IN ('cancelled', 'rejected')
      AND sc.id = $1
    `, [session.slotId]);

    if (conflictRes.rows.length > 0) {
      clearBookingSession(from);
      const activeSports = await getActiveFacilities();
      return sendInteractiveButtons({
        to: from,
        headerText: 'Slot Conflict',
        bodyText: `⚠️ Apologies! This slot was booked right before your UPI Ref ID was received.\n\nPlease contact our arena manager to assign you another slot or issue an immediate refund.`,
        buttons: buildSportActionButtons(activeSports, { includeStaff: true, bookButtonTitle: '🏟️ Other Slots' }),
      });
    }

    // Find or create user - standardize to 10-digit number without country code
    const customerPhone = normalizeTo10Digits(from);
    let userRes = await pool.query('SELECT id, name FROM users WHERE phone = $1', [customerPhone]);
    let userId;
    if (userRes.rows.length === 0) {
      const newUser = await pool.query(
        'INSERT INTO users (name, phone, role) VALUES ($1, $2, $3) RETURNING id',
        [session.userName || userName || 'WhatsApp Player', customerPhone, 'user']
      );
      userId = newUser.rows[0].id;
    } else {
      userId = userRes.rows[0].id;
    }

    // Check if bank SMS credit was already received for this payment (Race condition: Bank SMS arrived first)
    const cachedMatch = await bankSmsMatchingService.checkCachedBankCreditForUtr({
      amount: session.price,
      utr: cleanUtr,
    });
    const isAutoApproved = cachedMatch.matched;
    const initialPaymentMode = isAutoApproved ? 'bank_sms' : 'upi_qr';

    const coinsRedeemed = session.coinsRedeemed || 0;
    const coinsDiscountAmount = session.coinsDiscountAmount || 0;
    const couponCode = session.couponCode || null;
    const couponDiscount = session.couponDiscount || 0;

    // Insert booking into Neon DB
    const bookingRes = await pool.query(`
      INSERT INTO bookings (
        user_id, slot_id, status, payment_status, paid_amount, remaining_amount,
        is_manual, payment_mode, utr_number, coupon_code, discount_amount,
        coins_redeemed, coins_discount_amount, loyalty_status
      ) VALUES ($1, $2, 'pending_verification', 'pending', $3, 0, false, $4, $5, $6, $7, $8, $9, $10)
      RETURNING *
    `, [
      userId,
      session.slotId,
      session.price,
      initialPaymentMode,
      cleanUtr,
      couponCode,
      couponDiscount,
      coinsRedeemed,
      coinsDiscountAmount,
      coinsRedeemed > 0 ? 'redeemed' : 'none'
    ]);

    const createdBooking = bookingRes.rows[0];
    const bookingIdCode = createdBooking.id.substring(0, 8).toUpperCase();

    // Record coupon redemption if applied
    if (couponCode) {
      try {
        let cId = session.couponId;
        if (!cId) {
          const cLookup = await pool.query('SELECT id FROM coupons WHERE UPPER(code) = $1', [couponCode.toUpperCase()]);
          if (cLookup.rows.length > 0) cId = cLookup.rows[0].id;
        }
        if (cId) {
          await couponService.recordRedemptionInTransaction(pool, {
            couponId: cId,
            bookingId: createdBooking.id,
            phone: customerPhone,
            discountAmount: couponDiscount,
            finalPaidAmount: session.price,
          });
        }
      } catch (cErr) {
        console.error('[COUPON REDEMPTION ON WA BOOKING ERROR]', cErr.message);
      }
    }

    // Deduct redeemed coins from wallet atomically
    if (coinsRedeemed > 0) {
      try {
        await loyaltyService.applyRedemptionInTransaction(pool, {
          bookingId: createdBooking.id,
          phone: customerPhone,
          coinsToRedeem: coinsRedeemed,
          channel: 'whatsapp',
        });
      } catch (lErr) {
        console.error('[LOYALTY DEDUCT ON WA BOOKING ERROR]', lErr.message);
      }
    }

    // Clear session
    clearBookingSession(from);

    // Invalidate caches & notify connected admin clients
    await cache.delPattern('bookings:*');
    await cache.delPattern('slots:*');
    await cache.del('admin:stats');

    if (io) {
      io.emit('booking_updated');
    }

    if (isAutoApproved) {
      // 1. Claim cached credit to prevent double usage
      await bankSmsMatchingService.claimCachedCreditForBooking(cachedMatch.credit.id, createdBooking.id);

      // 2. Auto-approve the booking (generates Entry QR pass & delivers via WhatsApp)
      await adminBookingService.approveBookingById({
        bookingId: createdBooking.id,
        io,
        adminIdentifier: 'system_bank_sms',
      });

      // 3. Notify Admin's personal WhatsApp in real-time
      const adminPhones = getAdminNotificationPhones();
      const couponNote = couponCode ? `\n🎟️ *Coupon Applied:* ${couponCode} (-₹${couponDiscount})` : '';
      const coinsNote = coinsRedeemed > 0 ? `\n🪙 *Trimurti Coins:* ${coinsRedeemed} TC (-₹${coinsDiscountAmount})` : '';
      const adminAlert =
`⚡ *AUTO-APPROVED BY BANK SMS* 🏦

📋 *Booking ID:* #${bookingIdCode}
🏟️ *Facility:* ${session.turfName}
📅 *Date:* ${session.date}
⏰ *Time:* ${session.timeStr}
👤 *Player:* ${session.userName || userName || 'WhatsApp Player'} (+91 ${customerPhone})
💰 *Amount:* ₹${session.price}${couponNote}${coinsNote}
💳 *Bank UTR:* ${cachedMatch.credit.utr_number}

✅ Pre-cached Bank SMS matched! Official Entry Pass with QR code generated and sent to customer.`;

      for (const adminPhone of adminPhones) {
        sendTextMessage({ to: adminPhone, text: adminAlert }).catch(() => {});
      }

      const instantMsg =
`⚡ *INSTANT BANK VERIFICATION CONFIRMED!* 🏏⚽

📋 *Booking ID:* #${bookingIdCode}
🏟️ *Facility:* ${session.turfName}
📅 *Date:* ${session.date}
⏰ *Time:* ${session.timeStr}
💰 *Amount Verified:* ₹${session.price}${couponNote}${coinsNote}
💳 *Bank UTR:* ${cleanUtr}

✅ Your UPI payment has been verified directly with our bank!
Your official Gate Entry Pass with QR code is ready above. See you on the turf! 🔥`;

      return sendInteractiveButtons({
        to: from,
        headerText: 'Booking Confirmed!',
        bodyText: instantMsg,
        buttons: [
          { id: 'BTN_LOCATION', title: '📍 Directions' },
          { id: 'BTN_STAFF', title: '📞 Call Manager' },
        ],
      });
    }

    // If not yet matched with bank SMS, proceed with standard pending flow
    adminBookingService.notifyAdminNewBooking({
      bookingId: bookingRes.rows[0].id,
      io,
    }).catch(err => console.error('[NOTIFY ADMIN ON BOT BOOKING ERROR]', err));

    const successMsg =
`🎉 *BOOKING REQUEST SUBMITTED!*

📋 *Booking ID:* #${bookingIdCode}
🏟️ *Facility:* ${session.turfName}
📅 *Date:* ${session.date}
⏰ *Time:* ${session.timeStr}
💰 *Amount Paid:* ₹${session.price}${couponCode ? `\n🎟️ *Coupon Applied:* ${couponCode} (-₹${couponDiscount})` : ''}${coinsRedeemed > 0 ? `\n🪙 *Trimurti Coins:* ${coinsRedeemed} TC (-₹${coinsDiscountAmount})` : ''}
💳 *UPI Ref ID:* ${cleanUtr}

🔒 *YOUR SLOT IS TEMPORARILY LOCKED:*
We are holding this slot exclusively for you for 15 minutes. No other team or player can take your slot.

⚡ *EXPECTED VERIFICATION TIME:*
Our turf manager is verifying the UPI bank credit now. Verification usually takes *2 – 5 minutes*.

🎟️ *Official Gate Entry Pass:*
The second payment is verified, your official *Digital Entry Pass with QR code* will be delivered automatically right here!

🚨 *Need urgent confirmation before heading out?*
📞 Tap "Call Manager" below or call +91 9595153006 directly!`;

    return sendInteractiveButtons({
      to: from,
      headerText: 'Shri Trimurti Fitness Club',
      bodyText: successMsg,
      buttons: [
        { id: 'BTN_STAFF', title: '📞 Call Manager' },
        { id: 'BTN_LOCATION', title: '📍 Directions' },
        { id: 'BTN_CANCEL_BOOKING', title: '❌ Cancel' },
      ],
    });
  } catch (err) {
    console.error('[HANDLE UTR SUBMISSION ERROR]', err);
    return sendTextMessage({
      to: from,
      text: '⚠️ Error submitting your UPI payment. Please contact our desk directly at +91 9595153006.',
    });
  }
}

/**
 * Main intent router for incoming WhatsApp messages
 * @param {Object} args
 * @param {string} args.from - Customer WhatsApp phone number
 * @param {string} [args.text] - Plain text content
 * @param {string} [args.buttonPayload] - ID of clicked interactive button
 * @param {string} [args.userName] - WhatsApp profile name
 * @param {string} [args.messageId] - WhatsApp message identifier
 * @param {string} [args.mediaId] - Meta media ID if image was sent
 * @param {string} [args.mimeType] - MIME type of media
 * @param {string} [args.base64Data] - Direct base64 image data (if available)
 * @param {Object} [args.io] - Socket.IO instance
 */
async function handleIncomingMessage({
  from,
  text = '',
  buttonPayload = '',
  messageId = '',
  mediaId = null,
  mimeType = null,
  base64Data = null,
  userName = '',
  io = null,
}) {
  const normalizedText = (text || '').trim().toLowerCase();
  const payload = buttonPayload || '';

  // ----------------------------------------------------
  // Post-Match Feedback: 5-Star Rating Click
  // ----------------------------------------------------
  if (payload.startsWith('BTN_FEEDBACK_5STAR_')) {
    const bookingId = payload.replace('BTN_FEEDBACK_5STAR_', '').trim();
    try {
      await pool.query(
        `UPDATE bookings SET feedback_rating = 5 WHERE id = $1`,
        [bookingId]
      );
    } catch (dbErr) {
      console.error('[FEEDBACK 5-STAR ERROR]', dbErr.message);
    }

    let reviewUrl = process.env.GOOGLE_REVIEW_URL;
    if (!reviewUrl) {
      try {
        const sRes = await pool.query('SELECT google_review_url, google_maps_url FROM site_settings LIMIT 1');
        if (sRes.rows.length > 0) {
          reviewUrl = sRes.rows[0].google_review_url || sRes.rows[0].google_maps_url;
        }
      } catch {}
    }
    if (!reviewUrl || reviewUrl.includes('CQ5GqNxPpdl4ECE') || reviewUrl.includes('Akola') || reviewUrl.includes('search?q=')) {
      reviewUrl = 'https://g.page/r/CYbF2I4niX2FEBM/review';
    }

    const reviewMsg =
`Thank you so much! 🙌 We're thrilled your squad enjoyed the session!

Could you please take 15 seconds to tap below and leave us a quick 5-star review on Google? It really helps other local teams find our arena:

⭐⭐⭐⭐⭐
👉 ${reviewUrl}

Looking forward to hosting your squad again soon! 🏏⚽🔥`;

    return sendTextMessage({
      to: from,
      text: reviewMsg,
    });
  }

  // ----------------------------------------------------
  // Post-Match Feedback: Suggest Improvement Click
  // ----------------------------------------------------
  if (payload.startsWith('BTN_FEEDBACK_IMPROVE_')) {
    const bookingId = payload.replace('BTN_FEEDBACK_IMPROVE_', '').trim();
    try {
      await pool.query(
        `UPDATE bookings SET feedback_rating = 3 WHERE id = $1`,
        [bookingId]
      );
    } catch (dbErr) {
      console.error('[FEEDBACK IMPROVE ERROR]', dbErr.message);
    }

    userFeedbackSessions.set(from, { bookingId, createdAt: Date.now() });

    const improveMsg =
`Thank you for letting us know! 🙏

Our management team is dedicated to keeping the pitch, lighting, and facilities in championship condition.

Please reply directly with your thoughts, suggestions, or anything we can improve!

Our turf manager is also reachable directly at 📞 +91 9595153006.`;

    return sendTextMessage({
      to: from,
      text: improveMsg,
    });
  }

  // ----------------------------------------------------
  // Post-Match Feedback: Capture Typed User Feedback Comment
  // ----------------------------------------------------
  const feedbackSession = userFeedbackSessions.get(from);
  if (feedbackSession && !payload && text.trim().length > 1) {
    if (Date.now() - feedbackSession.createdAt < FEEDBACK_TTL_MS) {
      const comment = text.trim();
      try {
        await pool.query(
          `UPDATE bookings SET feedback_comment = $1 WHERE id = $2`,
          [comment, feedbackSession.bookingId]
        );
        if (io) {
          io.emit('feedback_received', { bookingId: feedbackSession.bookingId, comment });
        }
      } catch (err) {
        console.error('[FEEDBACK COMMENT DB ERROR]', err.message);
      }
      userFeedbackSessions.delete(from);

      return sendTextMessage({
        to: from,
        text: `Thank you for sharing your valuable feedback! 🙏 Our management team has noted this down and will address it promptly. We look forward to welcoming you back! 🏏⚽`,
      });
    } else {
      userFeedbackSessions.delete(from);
    }
  }

  // ----------------------------------------------------
  // Admin In-Chat Action: View Today's Full Schedule
  // ----------------------------------------------------
  if (payload === 'ADMIN_VIEW_TODAY_SCHEDULE' || /^view schedule$/i.test(rawTrimmed)) {
    const cleanFrom = from.replace(/\D/g, '');
    const isAdmin = await adminBookingService.isAuthorizedAdmin(cleanFrom);
    if (isAdmin) {
      const data = await adminBookingService.buildTodayScheduleData();
      return sendTextMessage({
        to: from,
        text: data.scheduleText,
      });
    }
  }

  // ----------------------------------------------------
  // Admin In-Chat Action: Approve or Reject Booking
  // ----------------------------------------------------
  const isApproveAction = payload.startsWith('BTN_ADMIN_APPROVE_') ||
    payload.toLowerCase() === 'approve payment' ||
    normalizedText === 'approve payment' ||
    normalizedText === 'approve';

  const isRejectAction = payload.startsWith('BTN_ADMIN_REJECT_') ||
    payload.toLowerCase() === 'reject payment' ||
    normalizedText === 'reject payment' ||
    normalizedText === 'reject';

  if (isApproveAction || isRejectAction) {
    const isApprove = isApproveAction;
    let targetBookingId = '';
    if (payload.startsWith('BTN_ADMIN_APPROVE_') || payload.startsWith('BTN_ADMIN_REJECT_')) {
      targetBookingId = payload.replace(isApprove ? 'BTN_ADMIN_APPROVE_' : 'BTN_ADMIN_REJECT_', '').trim();
    }

    const cleanFrom = from.replace(/\D/g, '');
    const isAdmin = await adminBookingService.isAuthorizedAdmin(cleanFrom);
    if (!isAdmin) {
      return sendTextMessage({
        to: from,
        text: '⛔ *Unauthorized:* Only registered club administrators can approve or reject bookings from WhatsApp.',
      });
    }

    // If bookingId wasn't passed directly in payload, find the most recent pending verification booking
    if (!targetBookingId) {
      const recentPending = await pool.query(
        `SELECT id FROM bookings WHERE status = 'pending_verification' OR payment_status = 'pending_verification' ORDER BY created_at DESC LIMIT 1`
      );
      if (recentPending.rows.length > 0) {
        targetBookingId = recentPending.rows[0].id;
      }
    }

    if (!targetBookingId) {
      return sendTextMessage({
        to: from,
        text: 'ℹ️ No pending booking found awaiting approval.',
      });
    }

    if (isApprove) {
      const result = await adminBookingService.approveBookingById({
        bookingId: targetBookingId,
        io,
        adminIdentifier: cleanFrom,
      });

      if (!result.success) {
        return sendTextMessage({
          to: from,
          text: `⚠️ Could not approve booking: ${result.message}`,
        });
      }

      return sendTextMessage({
        to: from,
        text: `✅ *Booking #${result.bookingCode} Approved!* 🏏⚽\n\nPlayer *${result.customerName}* has been issued their official Digital Entry Pass with QR code on WhatsApp!\n\n🏟️ *Turf:* ${result.turfName}\n📅 *Date:* ${result.dateStr}\n⏰ *Time:* ${result.timeStr}\n💰 *Amount:* ₹${result.amount}\n💳 *UPI Ref ID:* ${result.utr || 'N/A'}`,
      });
    } else {
      const result = await adminBookingService.rejectBookingById({
        bookingId: targetBookingId,
        io,
        adminIdentifier: cleanFrom,
        reason: 'Payment could not be verified by admin',
      });

      if (!result.success) {
        return sendTextMessage({
          to: from,
          text: `⚠️ Could not reject booking: ${result.message}`,
        });
      }

      return sendTextMessage({
        to: from,
        text: `❌ *Booking #${result.bookingCode} Rejected.* The slot (${result.dateStr} at ${result.timeStr}) has been released back to available.`,
      });
    }
  }

  // ----------------------------------------------------
  // Admin In-Chat Action: Approve or Reject Tournament Registration
  // ----------------------------------------------------
  const isTrnApproveAction = payload.startsWith('BTN_TRN_APPROVE_') ||
    payload.toLowerCase() === 'approve team' ||
    normalizedText === 'approve team';

  const isTrnRejectAction = payload.startsWith('BTN_TRN_REJECT_') ||
    payload.toLowerCase() === 'reject team' ||
    normalizedText === 'reject team';

  if (isTrnApproveAction || isTrnRejectAction) {
    const isApprove = isTrnApproveAction;
    let targetRegId = '';
    if (payload.startsWith('BTN_TRN_APPROVE_') || payload.startsWith('BTN_TRN_REJECT_')) {
      targetRegId = payload.replace(isApprove ? 'BTN_TRN_APPROVE_' : 'BTN_TRN_REJECT_', '').trim();
    }

    const cleanFrom = from.replace(/\D/g, '');
    const isAdmin = await adminBookingService.isAuthorizedAdmin(cleanFrom);
    if (!isAdmin) {
      return sendTextMessage({
        to: from,
        text: '⛔ *Unauthorized:* Only registered club administrators can approve or reject tournament teams from WhatsApp.',
      });
    }

    // If regId wasn't passed directly in payload, find the most recent pending tournament registration
    if (!targetRegId) {
      const recentPending = await pool.query(
        `SELECT id FROM tournament_registrations WHERE payment_status = 'pending_verification' ORDER BY created_at DESC LIMIT 1`
      );
      if (recentPending.rows.length > 0) {
        targetRegId = recentPending.rows[0].id;
      }
    }

    if (!targetRegId) {
      return sendTextMessage({
        to: from,
        text: 'ℹ️ No pending tournament registration found awaiting approval.',
      });
    }

    const result = await adminBookingService.processTournamentRegistrationAction({
      registrationId: targetRegId,
      action: isApprove ? 'approve' : 'reject',
      rejectionReason: 'Payment could not be verified by admin',
      io,
      adminIdentifier: cleanFrom,
    });

    if (!result.success) {
      return sendTextMessage({
        to: from,
        text: `⚠️ Could not ${isApprove ? 'approve' : 'reject'} tournament registration: ${result.message}`,
      });
    }

    if (isApprove) {
      return sendTextMessage({
        to: from,
        text: `✅ *Tournament Registration Approved!* 🏆🏏⚽\n\nTeam *${result.teamName}* has been officially confirmed for *${result.tournamentName}*!\n\nCaptain *${result.captainName}* has been issued their confirmation pass on WhatsApp & Email.`,
      });
    } else {
      return sendTextMessage({
        to: from,
        text: `❌ *Tournament Registration Rejected.* Registration for Team *${result.teamName}* in *${result.tournamentName}* has been rejected and the slot has been released.`,
      });
    }
  }

  // ----------------------------------------------------
  // A0. Website Slot Booking OTP Verification (e.g. "VERIFY 1234" or 4-digit code)
  // ----------------------------------------------------
  const verifyMatch = normalizedText.match(/(?:verify\s*)?(\b\d{4}\b)/i);
  if (verifyMatch) {
    const candidateOtp = verifyMatch[1];
    const cleanPhone = from.replace(/\D/g, '');
    const phoneNo91 = cleanPhone.startsWith('91') && cleanPhone.length === 12 ? cleanPhone.substring(2) : cleanPhone;

    try {
      const otpRes = await pool.query(
        `SELECT id, otp_code, phone FROM otp_verifications 
         WHERE (phone = $1 OR phone = $2) 
           AND otp_code = $3 
           AND verified = false 
           AND expires_at > NOW() 
         ORDER BY id DESC LIMIT 1`,
        [cleanPhone, phoneNo91, candidateOtp]
      );

      if (otpRes.rows.length > 0) {
        await pool.query('UPDATE otp_verifications SET verified = true WHERE id = $1', [otpRes.rows[0].id]);
        await cache.set(`otp_verified:whatsapp:${cleanPhone}`, 'true', 900);
        await cache.set(`otp_verified:whatsapp:${phoneNo91}`, 'true', 900);

        if (io) {
          io.emit('otp_verified', { 
            phone: cleanPhone, 
            phoneNo91,
            channel: 'whatsapp' 
          });
        }

        return sendTextMessage({
          to: from,
          text: `✅ *Mobile Number Verified!* 🏏⚽\n\nYour mobile number has been successfully verified for *Shri Trimurti Fitness Club*.\n\nYou can now return to your browser to complete your slot booking and lock in your match!`,
        });
      }
    } catch (otpErr) {
      console.error('[WHATSAPP OTP VERIFY ERROR]', otpErr.message);
    }
  }

  // ----------------------------------------------------
  // A. Check for Active Booking Session
  // ----------------------------------------------------
  const activeSession = getBookingSession(from);

  // User explicitly wants to cancel reservation
  if (
    payload === 'BTN_CANCEL_BOOKING' ||
    ['cancel', 'abort', 'stop', 'back', 'nahi', 'no'].includes(normalizedText)
  ) {
    if (activeSession) {
      clearBookingSession(from);
      const activeSports = await getActiveFacilities();
      return sendInteractiveButtons({
        to: from,
        headerText: 'Reservation Cancelled',
        bodyText: `Your reservation for ${activeSession.turfName} (${activeSession.timeStr}) has been released.\n\nLet us know if you'd like to check other times!`,
        buttons: buildSportActionButtons(activeSports, { includePricing: true }),
      });
    }
  }

  // User is in AWAITING_PAYMENT state and sends message
  if (activeSession && activeSession.state === 'AWAITING_PAYMENT') {
    // 0. User requests to apply Trimurti Coins discount
    if (
      payload === 'BTN_USE_LOYALTY_COINS' ||
      normalizedText.includes('use coin') ||
      normalizedText.includes('redeem coin') ||
      normalizedText === 'redeem' ||
      normalizedText === 'use coins' ||
      normalizedText === 'coins use'
    ) {
      try {
        const loyaltyStatus = await loyaltyService.getWalletStatus(from);
        if (!loyaltyStatus || loyaltyStatus.spendable_balance <= 0) {
          return sendTextMessage({
            to: from,
            text: `⚠️ You do not have spendable Trimurti Coins right now. Complete your current milestone to unlock your vault!`,
          });
        }

        const basePrice = activeSession.originalPrice || activeSession.price;
        const couponDiscount = activeSession.couponDiscount || 0;
        const currentPayable = Math.max(300, basePrice - couponDiscount);
        const maxCoinsAllowed = Math.max(0, currentPayable - 300);

        if (maxCoinsAllowed <= 0) {
          return sendTextMessage({
            to: from,
            text: `⚠️ Your slot payable is already at the minimum allowed rate of ₹300. Trimurti Coins cannot be used below ₹300.`,
          });
        }

        const coinsToUse = Math.min(loyaltyStatus.spendable_balance, maxCoinsAllowed);
        const discountVal = coinsToUse * (loyaltyStatus.coin_value_inr || 1.0);
        const discountedPrice = Math.max(300, basePrice - couponDiscount - discountVal);

        activeSession.originalPrice = basePrice;
        activeSession.price = discountedPrice;
        activeSession.coinsRedeemed = coinsToUse;
        activeSession.coinsDiscountAmount = discountVal;
        setBookingSession(from, activeSession);

        const { upi_id: upiId } = await getLiveUpiSettings();
        const upiPayLink = `upi://pay?pa=${upiId}&am=${discountedPrice}&pn=Trimurti`;
        const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&margin=10&data=${encodeURIComponent(upiPayLink)}`;

        // Send updated QR code image
        await sendImageMessage({
          to: from,
          imageUrl: qrUrl,
          caption: `📲 Scan to Pay ₹${discountedPrice} for ${activeSession.turfName}\n⏰ Slot: ${activeSession.timeStr}`,
        });

        let appliedMsg = '';
        const buttons = [];

        if (activeSession.couponCode && couponDiscount > 0) {
          appliedMsg =
`✅ *COUPON & COINS APPLIED!* 🪙

🌟 *Coupon (${activeSession.couponCode}):* -₹${couponDiscount}
🪙 *Trimurti Coins (${coinsToUse} TC):* -₹${discountVal}
💰 *Total Savings:* -₹${couponDiscount + discountVal}
🔥 *New Amount Due:* *₹${discountedPrice}* _(was ₹${basePrice})_
🏟️ *Turf:* ${activeSession.turfName} (${activeSession.timeStr})

📲 *1-Tap Pay:* ${upiPayLink}
👉 *UPI ID:* \`${upiId}\`

⚡ Reply with the *last 4 digits of your UPI Ref ID* (e.g. \`8901\`) or send payment screenshot to confirm!`;

          buttons.push({ id: 'BTN_REMOVE_COINS', title: '🗑️ Remove Coins' });
          buttons.push({ id: 'BTN_REMOVE_COUPON', title: '🗑️ Remove Coupon' });
          buttons.push({ id: 'BTN_CANCEL_BOOKING', title: '❌ Cancel Booking' });
        } else {
          appliedMsg =
`✅ *TRIMURTI COINS REDEEMED!* 🪙

🪙 Deducted *${coinsToUse} Trimurti Coins* (₹${discountVal} OFF)!
💰 *New Amount Due:* *₹${discountedPrice}* _(was ₹${basePrice})_
🏟️ *Turf:* ${activeSession.turfName} (${activeSession.timeStr})

🎉 *Have a coupon too?* Reply with your coupon code (e.g. *WELCOME100* or VIP code) to stack even more discount!

📲 *1-Tap Pay:* ${upiPayLink}
👉 *UPI ID:* \`${upiId}\`

⚡ Reply with the *last 4 digits of your UPI Ref ID* (e.g. \`8901\`) or send payment screenshot to confirm!`;

          buttons.push({ id: 'BTN_REMOVE_COINS', title: '🗑️ Remove Coins' });
          buttons.push({ id: 'BTN_CANCEL_BOOKING', title: '❌ Cancel Booking' });
          buttons.push({ id: 'BTN_STAFF', title: '👤 Talk to Desk' });
        }

        return sendInteractiveButtons({
          to: from,
          headerText: 'Discount Applied!',
          bodyText: appliedMsg,
          buttons,
        });
      } catch (applyErr) {
        console.error('[APPLY COINS WA ERROR]', applyErr.message);
      }
    }

    // 0a. User requests to remove Trimurti Coins discount
    if (
      payload === 'BTN_REMOVE_COINS' ||
      normalizedText.includes('remove coin') ||
      normalizedText.includes('cancel coin') ||
      normalizedText.includes('remove points')
    ) {
      if (activeSession.coinsRedeemed > 0) {
        const basePrice = activeSession.originalPrice || activeSession.price;
        const couponDiscount = activeSession.couponDiscount || 0;
        const revertedPrice = Math.max(300, basePrice - couponDiscount);

        activeSession.price = revertedPrice;
        activeSession.coinsRedeemed = 0;
        activeSession.coinsDiscountAmount = 0;
        setBookingSession(from, activeSession);

        const { upi_id: upiId } = await getLiveUpiSettings();
        const upiPayLink = `upi://pay?pa=${upiId}&am=${revertedPrice}&pn=Trimurti`;
        const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&margin=10&data=${encodeURIComponent(upiPayLink)}`;

        await sendImageMessage({
          to: from,
          imageUrl: qrUrl,
          caption: `📲 Scan to Pay ₹${revertedPrice} for ${activeSession.turfName}\n⏰ Slot: ${activeSession.timeStr}`,
        });

        const removedMsg =
`🗑️ *Trimurti Coins Removed.*
Amount due is now *₹${revertedPrice}*.${couponDiscount > 0 ? `\n(Coupon *${activeSession.couponCode}* is still active: -₹${couponDiscount})` : ''}

📲 *1-Tap Pay:* ${upiPayLink}
👉 *UPI ID:* \`${upiId}\`

⚡ Reply with the *last 4 digits of your UPI Ref ID* (or share payment screenshot) to complete your booking!`;

        const buttons = [];
        buttons.push({ id: 'BTN_USE_LOYALTY_COINS', title: '🪙 Re-Apply Coins' });
        if (activeSession.couponCode) {
          buttons.push({ id: 'BTN_REMOVE_COUPON', title: '🗑️ Remove Coupon' });
        }
        buttons.push({ id: 'BTN_CANCEL_BOOKING', title: '❌ Cancel Booking' });

        return sendInteractiveButtons({
          to: from,
          headerText: 'Coins Removed',
          bodyText: removedMsg,
          buttons: buttons.slice(0, 3),
        });
      }
    }

    // 0b. User requests to remove coupon discount
    if (
      payload === 'BTN_REMOVE_COUPON' ||
      normalizedText.includes('remove coupon') ||
      normalizedText.includes('cancel coupon')
    ) {
      if (activeSession.couponCode) {
        const basePrice = activeSession.originalPrice || activeSession.price;
        const coinsDiscount = activeSession.coinsDiscountAmount || 0;
        const revertedPrice = Math.max(300, basePrice - coinsDiscount);

        activeSession.price = revertedPrice;
        activeSession.couponCode = null;
        activeSession.couponDiscount = 0;
        activeSession.couponId = null;
        setBookingSession(from, activeSession);

        const { upi_id: upiId } = await getLiveUpiSettings();
        const upiPayLink = `upi://pay?pa=${upiId}&am=${revertedPrice}&pn=Trimurti`;
        const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&margin=10&data=${encodeURIComponent(upiPayLink)}`;

        await sendImageMessage({
          to: from,
          imageUrl: qrUrl,
          caption: `📲 Scan to Pay ₹${revertedPrice} for ${activeSession.turfName}\n⏰ Slot: ${activeSession.timeStr}`,
        });

        const removedMsg =
`🗑️ *Coupon Removed.*
Amount due is now *₹${revertedPrice}*.${coinsDiscount > 0 ? `\n(Trimurti Coins are still active: -₹${coinsDiscount})` : ''}

📲 *1-Tap Pay:* ${upiPayLink}
👉 *UPI ID:* \`${upiId}\`

⚡ Reply with the *last 4 digits of your UPI Ref ID* (or share payment screenshot) to complete your booking!`;

        const buttons = [];
        if (coinsDiscount > 0) {
          buttons.push({ id: 'BTN_REMOVE_COINS', title: '🗑️ Remove Coins' });
        } else {
          buttons.push({ id: 'BTN_USE_LOYALTY_COINS', title: '🪙 Use Coins' });
        }
        buttons.push({ id: 'BTN_CANCEL_BOOKING', title: '❌ Cancel Booking' });
        buttons.push({ id: 'BTN_STAFF', title: '👤 Talk to Desk' });

        return sendInteractiveButtons({
          to: from,
          headerText: 'Coupon Removed',
          bodyText: removedMsg,
          buttons: buttons.slice(0, 3),
        });
      }
    }

    // 0c. User sends a coupon code (e.g. WELCOME100, HARSH100, apply WELCOME100)
    const rawTrimmed = (text || '').trim();
    const explicitCouponMatch = rawTrimmed.match(/^(?:apply|code|coupon|use|promo)\s+([A-Za-z0-9_-]{2,20})$/i);
    const isAlphanumericCandidate = !/^\d+$/.test(rawTrimmed) && /^[A-Za-z0-9_-]{3,20}$/.test(rawTrimmed);

    let couponToTry = null;
    let isExplicitPrefix = false;

    if (explicitCouponMatch) {
      couponToTry = explicitCouponMatch[1].toUpperCase();
      isExplicitPrefix = true;
    } else if (isAlphanumericCandidate) {
      try {
        const cCheck = await pool.query('SELECT id FROM coupons WHERE UPPER(code) = $1', [rawTrimmed.toUpperCase()]);
        if (cCheck.rows.length > 0) {
          couponToTry = rawTrimmed.toUpperCase();
        }
      } catch (checkErr) {
        // ignore and continue
      }
    }

    if (couponToTry) {
      try {
        const basePrice = activeSession.originalPrice || activeSession.price;
        const valResult = await couponService.validateCouponCode({
          code: couponToTry,
          phone: from,
          amount: basePrice,
          slotCount: activeSession.slotCount || 1,
        });

        if (valResult.valid) {
          const couponDiscount = valResult.discount_amount;
          let coinsDiscount = activeSession.coinsDiscountAmount || 0;
          let coinsRedeemed = activeSession.coinsRedeemed || 0;

          // If coins were already redeemed, re-verify they fit within the 300 price floor with this new coupon
          if (coinsRedeemed > 0) {
            const maxCoinsAllowed = Math.max(0, (basePrice - couponDiscount) - 300);
            coinsRedeemed = Math.min(coinsRedeemed, maxCoinsAllowed);
            coinsDiscount = coinsRedeemed; // 1 coin = ₹1
            activeSession.coinsRedeemed = coinsRedeemed;
            activeSession.coinsDiscountAmount = coinsDiscount;
          }

          const discountedPrice = Math.max(300, basePrice - couponDiscount - coinsDiscount);

          activeSession.originalPrice = basePrice;
          activeSession.price = discountedPrice;
          activeSession.couponCode = valResult.coupon.code;
          activeSession.couponDiscount = couponDiscount;
          activeSession.couponId = valResult.coupon.id;
          setBookingSession(from, activeSession);

          const { upi_id: upiId } = await getLiveUpiSettings();
          const upiPayLink = `upi://pay?pa=${upiId}&am=${discountedPrice}&pn=Trimurti`;
          const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&margin=10&data=${encodeURIComponent(upiPayLink)}`;

          // Send updated QR code image
          await sendImageMessage({
            to: from,
            imageUrl: qrUrl,
            caption: `📲 Scan to Pay ₹${discountedPrice} for ${activeSession.turfName}\n⏰ Slot: ${activeSession.timeStr}`,
          });

          // Check if player has spendable coins ready to use (if not yet redeemed)
          let hasSpendableCoins = false;
          let spendableBalance = 0;
          if (coinsRedeemed === 0) {
            try {
              const lStatus = await loyaltyService.getWalletStatus(from);
              if (lStatus && lStatus.loyalty_enabled && lStatus.spendable_balance > 0) {
                const maxUsable = Math.min(lStatus.spendable_balance, Math.max(0, (basePrice - couponDiscount) - 300));
                if (maxUsable > 0) {
                  hasSpendableCoins = true;
                  spendableBalance = maxUsable;
                }
              }
            } catch {}
          }

          let couponAppliedMsg = '';
          const buttons = [];

          if (coinsRedeemed > 0) {
            couponAppliedMsg =
`🎉 *COUPON & COINS APPLIED!* 🪙

🌟 *Coupon (${valResult.coupon.code}):* -₹${couponDiscount}
🪙 *Trimurti Coins (${coinsRedeemed} TC):* -₹${coinsDiscount}
💰 *Total Savings:* -₹${couponDiscount + coinsDiscount}
🔥 *New Amount Due:* *₹${discountedPrice}* _(was ₹${basePrice})_
🏟️ *Turf:* ${activeSession.turfName} (${activeSession.timeStr})

📲 *1-Tap Pay:* ${upiPayLink}
👉 *UPI ID:* \`${upiId}\`

⚡ Reply with the *last 4 digits of your UPI Ref ID* (or share payment screenshot) to complete your discounted booking!`;

            buttons.push({ id: 'BTN_REMOVE_COUPON', title: '🗑️ Remove Coupon' });
            buttons.push({ id: 'BTN_REMOVE_COINS', title: '🗑️ Remove Coins' });
            buttons.push({ id: 'BTN_CANCEL_BOOKING', title: '❌ Cancel Booking' });
          } else if (hasSpendableCoins) {
            couponAppliedMsg =
`🎉 *COUPON ${valResult.coupon.code} APPLIED!*

💸 *Discount:* -₹${couponDiscount}
💰 *New Amount Due:* *₹${discountedPrice}* _(was ₹${basePrice})_
🏟️ *Turf:* ${activeSession.turfName} (${activeSession.timeStr})

🪙 *Bonus:* You have ${spendableBalance} Spendable Coins! Tap *🪙 Use Coins* below to stack an extra ₹${spendableBalance} OFF!

📲 *1-Tap Pay:* ${upiPayLink}
👉 *UPI ID:* \`${upiId}\`

⚡ Reply with the *last 4 digits of your UPI Ref ID* (or share payment screenshot) to complete your discounted booking!`;

            buttons.push({ id: 'BTN_USE_LOYALTY_COINS', title: `🪙 Use ${spendableBalance} Coins` });
            buttons.push({ id: 'BTN_REMOVE_COUPON', title: '🗑️ Remove Coupon' });
            buttons.push({ id: 'BTN_CANCEL_BOOKING', title: '❌ Cancel Booking' });
          } else {
            couponAppliedMsg =
`🎉 *COUPON ${valResult.coupon.code} APPLIED!*

💸 *Discount:* -₹${couponDiscount}
💰 *New Amount Due:* *₹${discountedPrice}* _(was ₹${basePrice})_
🏟️ *Turf:* ${activeSession.turfName} (${activeSession.timeStr})

📲 *1-Tap Pay:* ${upiPayLink}
👉 *UPI ID:* \`${upiId}\`

⚡ Reply with the *last 4 digits of your UPI Ref ID* (or share payment screenshot) to complete your discounted booking!`;

            buttons.push({ id: 'BTN_REMOVE_COUPON', title: '🗑️ Remove Coupon' });
            buttons.push({ id: 'BTN_CANCEL_BOOKING', title: '❌ Cancel Booking' });
            buttons.push({ id: 'BTN_STAFF', title: '👤 Talk to Desk' });
          }

          return sendInteractiveButtons({
            to: from,
            headerText: 'Coupon Applied!',
            bodyText: couponAppliedMsg,
            buttons,
          });
        } else if (isExplicitPrefix || valResult.status === 404) {
          const { upi_id: upiId } = await getLiveUpiSettings();
          const upiPayLink = `upi://pay?pa=${upiId}&am=${activeSession.price}&pn=Trimurti`;

          const errorMsg =
`⚠️ *${valResult.error || 'Invalid coupon code.'}*
Please check the spelling or proceed with payment of *₹${activeSession.price}*.

📲 *1-Tap Pay:* ${upiPayLink}

⚡ Reply with your *4-digit UPI Ref ID* (or share payment screenshot) to complete booking.`;

          return sendInteractiveButtons({
            to: from,
            headerText: 'Coupon Error',
            bodyText: errorMsg,
            buttons: [
              { id: 'BTN_CANCEL_BOOKING', title: '❌ Cancel Booking' },
              { id: 'BTN_STAFF', title: '👤 Talk to Desk' },
            ],
          });
        }
      } catch (valErr) {
        console.error('[COUPON VALIDATION IN BOT ERROR]', valErr.message);
      }
    }

    // 1. User uploaded a payment screenshot or media
    if (mediaId || base64Data || text === 'PAYMENT_SCREENSHOT_UPLOADED') {
      if (mediaId || base64Data) {
        console.log(`[BOT OCR] Processing payment screenshot for ${from} (Slot: ${activeSession.slotId})...`);

        // 1. Mark incoming message as read (blue checkmarks) immediately
        if (messageId) {
          whatsapp.markMessageAsRead(messageId).catch((err) =>
            console.warn('[BOT OCR] Failed to mark message as read:', err.message)
          );
        }

        // 2. Send instant acknowledgement & download/compress/run OCR concurrently
        const [, ocrResult] = await Promise.all([
          whatsapp.sendTextMessage({
            to: from,
            text: `📸 *Payment screenshot received!* ⏳\n\n🔍 Reading your UPI reference / UTR number with AI for *${activeSession.turfName}*...\n_Please wait a few seconds..._ ⚡`,
          }).catch((err) => console.error('[BOT OCR] Failed to send instant ack:', err.message)),
          receiptOcrService.processReceiptImage({
            mediaId,
            mimeType,
            base64Data,
          }),
        ]);

        if (ocrResult.success && (ocrResult.last4 || ocrResult.utr)) {
          // If 4-digit collided with older booking but 12-digit UTR is available, use 12-digit UTR
          let chosenUtr = ocrResult.last4;
          if (chosenUtr && ocrResult.utr && ocrResult.utr.length >= 10) {
            const checkCollision = await pool.query(
              "SELECT id FROM bookings WHERE utr_number = $1 AND status NOT IN ('cancelled', 'rejected')",
              [chosenUtr]
            );
            if (checkCollision.rows.length > 0) {
              chosenUtr = ocrResult.utr; // Auto-bypass 4-digit collision with full 12-digit UTR
            }
          }
          if (!chosenUtr) {
            chosenUtr = ocrResult.utr;
          }

          const displayDigits = ocrResult.last4 || chosenUtr.slice(-4);
          const appInfo = ocrResult.app && ocrResult.app !== 'Unknown' ? ` via ${ocrResult.app}` : '';

          await sendTextMessage({
            to: from,
            text: `📸 *Payment Screenshot Verified!* 🏏⚽\n\nDetected UPI Ref ID ending in *${displayDigits}*${appInfo}.\nSubmitting your booking for admin verification...`,
          });

          return handleUtrSubmission({
            from,
            utr: chosenUtr,
            session: activeSession,
            io,
            userName,
          });
        }

        // OCR could not detect UPI Ref ID from image (e.g. blurry image or not a receipt)
        pool.query(
          `INSERT INTO whatsapp_logs (phone, template_name, status, response) VALUES ($1, $2, $3, $4)`,
          [
            from,
            'ocr_receipt_diag',
            'failed',
            JSON.stringify({
              error: ocrResult.error || null,
              isPaymentReceipt: ocrResult.isPaymentReceipt,
              raw: ocrResult.raw || null,
              mediaId: mediaId || null,
              mimeType: mimeType || null,
              hasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
              hasGoogleKey: Boolean(process.env.GOOGLE_API_KEY),
            }),
          ]
        ).catch(() => {});

        return sendInteractiveButtons({
          to: from,
          headerText: 'Payment Verification',
          bodyText: `📸 We received your image, but couldn't clearly detect the UPI Ref ID.\n\nTo complete your booking for ${activeSession.turfName} (${activeSession.timeStr}), please type and send the *last 4 digits of your UPI Ref ID* from your receipt (e.g. \`8901\`).`,
          buttons: [
            { id: 'BTN_STAFF', title: '👤 Talk to Desk' },
            { id: 'BTN_CANCEL_BOOKING', title: '❌ Cancel' },
          ],
        });
      }

      // Fallback if text is PAYMENT_SCREENSHOT_UPLOADED without media data
      return sendInteractiveButtons({
        to: from,
        headerText: 'Payment Received',
        bodyText: `📸 Thank you! We received your payment confirmation.\n\nTo ensure instant verification with our bank, please type and send the *last 4 digits of your UPI Ref ID* from your receipt (e.g. \`8901\`).`,
        buttons: [
          { id: 'BTN_STAFF', title: '👤 Talk to Desk' },
          { id: 'BTN_CANCEL_BOOKING', title: '❌ Cancel' },
        ],
      });
    }

    // 2. Check if message contains 4 or more numeric digits for UPI reference (or last 4 digits)
    const utrMatch = (text || '').match(/\b\d{4,18}\b/);
    if (utrMatch) {
      return handleUtrSubmission({
        from,
        utr: utrMatch[0],
        session: activeSession,
        io,
        userName,
      });
    }

    // Check if user texted about screenshot or paid
    if (normalizedText.includes('screenshot') || normalizedText.includes('paid')) {
      return sendInteractiveButtons({
        to: from,
        headerText: 'Payment Received',
        bodyText: `📸 Thank you! We received your payment confirmation.\n\nTo ensure instant verification with our bank, please type and send the *last 4 digits of your UPI Ref ID* from your receipt (e.g. \`8901\`).`,
        buttons: [
          { id: 'BTN_STAFF', title: '👤 Talk to Desk' },
          { id: 'BTN_CANCEL_BOOKING', title: '❌ Cancel' },
        ],
      });
    }

    // User sent text that doesn't look like a UTR
    return sendInteractiveButtons({
      to: from,
      headerText: 'Pending Payment',
      bodyText: `⏳ We are holding your ${activeSession.turfName} slot (${activeSession.timeStr}) for ₹${activeSession.price}.\n\nTo complete your booking, please reply with the *last 4 digits of your UPI Ref ID* (e.g. \`8901\`) or upload your *payment screenshot*.\n\nOr tap below to cancel:`,
      buttons: [
        { id: 'BTN_CANCEL_BOOKING', title: '❌ Cancel Booking' },
        { id: 'BTN_STAFF', title: '👤 Talk to Desk' },
      ],
    });
  }

  // Handle image upload when user has NO active booking session
  if (mediaId || base64Data) {
    const activeSports = await getActiveFacilities();
    return sendInteractiveButtons({
      to: from,
      headerText: 'Image Received',
      bodyText: `📸 We received your image, but you don't have an active slot reservation waiting for payment.\n\nWould you like to check available slots or book now?`,
      buttons: buildSportActionButtons(activeSports, { includeStaff: true }),
    });
  }

  // ----------------------------------------------------
  // Churn Outreach Re-Engagement Response Hook
  // If player replies "yes", "book", "ha", "haan", "reserve", "lock it"
  // ----------------------------------------------------
  if (
    !activeSession &&
    ['yes', 'ha', 'haan', 'book', 'lock', 'lock it', 'reserve', 'pls book', 'please book', 'karo book', 'book karo'].includes(normalizedText)
  ) {
    try {
      const fromClean = normalizeTo10Digits(from);
      const outreachRes = await pool.query(`
        SELECT col.*, s.date, s.start_time, s.end_time, s.price, s.is_available,
               t.name as turf_name, t.facility_type
        FROM churn_outreach_logs col
        JOIN slots s ON col.target_slot_id = s.id
        JOIN turfs t ON s.turf_id = t.id
        WHERE (col.customer_phone = $1 OR col.customer_phone = $2)
          AND col.status IN ('drafted', 'sent')
          AND col.created_at > NOW() - INTERVAL '7 days'
          AND s.date >= CURRENT_DATE
          AND s.is_available = true
          AND NOT EXISTS (
            SELECT 1 FROM bookings b
            WHERE b.slot_id = s.id
              AND b.status NOT IN ('cancelled', 'rejected')
          )
        ORDER BY col.created_at DESC
        LIMIT 1
      `, [fromClean, `91${fromClean}`]);

      if (outreachRes.rows.length > 0) {
        const match = outreachRes.rows[0];
        const slotTimeStr = `${match.start_time.substring(0, 5)} - ${match.end_time.substring(0, 5)}`;
        const dateStr = typeof match.date === 'string' ? match.date.substring(0, 10) : new Date(match.date).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

        setBookingSession(from, {
          state: 'AWAITING_PAYMENT',
          slotId: match.target_slot_id,
          turfId: match.preferred_turf_id,
          turfName: match.turf_name,
          date: dateStr,
          timeStr: slotTimeStr,
          price: Number(match.price) || 800,
          userName: match.customer_name || userName || 'WhatsApp Player',
        });

        await pool.query(
          "UPDATE churn_outreach_logs SET status = 'converted' WHERE id = $1",
          [match.id]
        );

        const upiSettings = await getLiveUpiSettings();
        const qrImageUrl = upiSettings.upi_qr_url;
        const promptPayMsg =
`🎉 *WELCOME BACK, CAPTAIN!* 🏏⚽

We have locked your favorite slot:
🏟️ *Facility:* ${match.turf_name}
📅 *Date:* ${dateStr}
⏰ *Time:* ${slotTimeStr}
💰 *Payable:* ₹${match.price}

📲 *HOW TO CONFIRM:*
1. Scan the UPI QR code below with GPay, PhonePe, or Paytm.
2. Transfer ₹${match.price}.
3. Reply here with the *last 4 digits of your UPI Ref ID* (or send a payment screenshot).

🔒 *Your slot is held exclusively for 15 minutes!*`;

        return sendImageMessage({
          to: from,
          imageUrl: qrImageUrl,
          caption: promptPayMsg,
        });
      }
    } catch (reEngageErr) {
      console.error('[RE-ENGAGE HOOK ERROR]', reEngageErr.message);
    }
  }

  // ----------------------------------------------------
  // A1. Loyalty Points & Vault Inquiry (e.g. "COINS", "POINTS", "WALLET")
  // ----------------------------------------------------
  if (
    payload === 'BTN_MY_COINS' ||
    ['coins', 'coin', 'points', 'point', 'rewards', 'reward', 'wallet', 'vault', 'balance'].includes(normalizedText)
  ) {
    try {
      const customerPhone = normalizeTo10Digits(from);
      const loyaltyStatus = await loyaltyService.getWalletStatus(from);
      if (!loyaltyStatus) {
        return sendTextMessage({
          to: from,
          text: `⚠️ Could not locate your rewards wallet. Book your first match to start accumulating Trimurti Coins!`,
        });
      }

      const activeSports = await getActiveFacilities();
      const sportsSummary = activeSports.map((f) => getSportMeta(f).displayName).join(', ') || 'Sports Turf';

      const walletMsg =
`🪙 *SHRI TRIMURTI REWARDS WALLET* 🏆

👤 *Captain:* ${userName || 'Player'} (+91 ${customerPhone})
📊 *Lifetime Matches:* ${loyaltyStatus.lifetime_bookings_count} Matches

${loyaltyStatus.spendable_balance > 0 ? `🔓 *SPENDABLE BALANCE:* *${loyaltyStatus.spendable_balance} TC* (Worth ₹${loyaltyStatus.spendable_inr_value})\n✅ Ready to redeem on your next ${sportsSummary} match!` : `💳 *Spendable Balance:* 0 Trimurti Coins`}

📦 *LOCKED VAULT PROGRESS:*
Cycle: Milestone ${loyaltyStatus.completed_milestones + 1} (Goal: ${loyaltyStatus.milestone_target} matches)
Progress: ${loyaltyStatus.current_cycle_bookings} / ${loyaltyStatus.milestone_target} Matches (${loyaltyStatus.progress_pct}%)
🔒 *Locked Coins:* ${loyaltyStatus.vault_balance} Trimurti Coins

🎯 *The Goal:* Complete ${loyaltyStatus.remaining_for_unlock} more matches to unlock ₹${loyaltyStatus.milestone_target * loyaltyStatus.coins_per_slot} in your wallet!

💡 _Every slot played adds +${loyaltyStatus.coins_per_slot} Trimurti Coins to your vault!_`;

      return sendInteractiveButtons({
        to: from,
        headerText: 'Trimurti Coins & Vault',
        bodyText: walletMsg,
        buttons: buildSportActionButtons(activeSports, { includeStaff: true }),
      });
    } catch (waLoyaltyErr) {
      console.error('[WHATSAPP LOYALTY CARD ERROR]', waLoyaltyErr.message);
    }
  }

  // ----------------------------------------------------
  // A2. Choose Sport List Menu & Direct Sport Selection
  // ----------------------------------------------------
  if (payload === 'BTN_CHOOSE_SPORT') {
    return sendSportSelectionMenu({ to: from });
  }

  if (payload.startsWith('SPORT_')) {
    const facilityRef = payload.replace('SPORT_', '').trim();
    return sendSlotsForFacility({ to: from, facilityRef });
  }

  // ----------------------------------------------------
  // B. Handle Direct Slot Selection & Flexible Range Selection
  // ----------------------------------------------------
  if (payload.startsWith('SLOT_PAGE_')) {
    // Format: SLOT_PAGE_<date>_<turfId>_<band>_<page>
    const rest = payload.replace('SLOT_PAGE_', '');
    const parts = rest.split('_');
    const selectedDate = parts[0];
    const pageNum = parseInt(parts[parts.length - 1], 10) || 1;
    const bandRaw = parts[parts.length - 2];
    const timeBand = bandRaw === 'all' ? null : bandRaw;
    const facilityRef = parts.slice(1, parts.length - 2).join('_');

    const result = await getAvailableSlotsForDate(facilityRef, selectedDate, timeBand);
    return sendSlotsListMenu({ to: from, facilityType: result.turfId || facilityRef, date: selectedDate, timeBand, result, page: pageNum });
  }

  if (payload.startsWith('CONFIRM_RANGE_')) {
    // Format: CONFIRM_RANGE_<date>_<turfId>_<HHmm>_<HHmm>
    const rest = payload.replace('CONFIRM_RANGE_', '');
    const parts = rest.split('_');
    const selectedDate = parts[0];
    const endHHmm = parts[parts.length - 1];
    const startHHmm = parts[parts.length - 2];
    const turfId = parts.slice(1, parts.length - 2).join('_');
    const startTime = `${startHHmm.slice(0, 2)}:${startHHmm.slice(2, 4)}:00`;
    const endTime = `${endHHmm.slice(0, 2)}:${endHHmm.slice(2, 4)}:00`;

    const resolved = await findOrCreateBookableSlot(pool, {
      turfId,
      date: selectedDate,
      startTime,
      endTime,
      tableNumber: 1,
      isManual: false,
    });
    if (resolved.error) {
      return sendInteractiveButtons({
        to: from,
        headerText: 'Slot Unavailable',
        bodyText: `⚠️ ${resolved.error}\n\nPlease choose another slot:`,
        buttons: [
          { id: `DATE_${selectedDate}_${turfId}`, title: '🗓️ Check Open Slots' },
          { id: 'BTN_STAFF', title: '👤 Talk to Desk' },
        ],
      });
    }
    return initiateSlotBooking({ from, slotId: resolved.slot.id, userName });
  }

  if (payload.startsWith('BOOK_RANGE_')) {
    // Format: BOOK_RANGE_<date>_<turfId>_<HHmm>_<HHmm>
    const rest = payload.replace('BOOK_RANGE_', '');
    const parts = rest.split('_');
    const selectedDate = parts[0];
    const endHHmm = parts[parts.length - 1];
    const startHHmm = parts[parts.length - 2];
    const turfId = parts.slice(1, parts.length - 2).join('_');
    const startTime = `${startHHmm.slice(0, 2)}:${startHHmm.slice(2, 4)}:00`;
    const endTime = `${endHHmm.slice(0, 2)}:${endHHmm.slice(2, 4)}:00`;

    const turf = await findFacilityByRef(turfId);
    if (!turf) {
      return sendTextMessage({ to: from, text: '⚠️ Selected facility could not be found.' });
    }

    const startMin = timeToMinutes(startTime);
    const closeMin = (Number(turf.closing_hour) || 23) * 60;
    const end90 = minutesToTimeStr(startMin + 90);
    const end120 = minutesToTimeStr(startMin + 120);

    const can90 = (startMin + 90 <= closeMin) && !(await hasOverlappingBooking(pool, {
      turfId: turf.id, physicalResourceId: turf.physical_resource_id, date: selectedDate, startTime, endTime: end90,
    }));
    const can120 = (startMin + 120 <= closeMin) && !(await hasOverlappingBooking(pool, {
      turfId: turf.id, physicalResourceId: turf.physical_resource_id, date: selectedDate, startTime, endTime: end120,
    }));

    // If extended durations (1.5h / 2h) are open, let player pick 1 hr vs 1.5 hr vs 2 hr in 1 tap!
    if (can90 || can120) {
      const extraHourDiscount = await getExtraHourDiscountAmount();
      const p60 = calculateRangePrice(turf, selectedDate, startTime, endTime, extraHourDiscount);
      const buttons = [
        {
          id: `CONFIRM_RANGE_${selectedDate}_${turf.id}_${startHHmm}_${endHHmm}`,
          title: `✅ 1 hr (₹${p60})`.slice(0, 20),
        },
      ];
      let detailsLines = `• *1 hr:* ${formatTime12h(startTime)} – ${formatTime12h(endTime)} (₹${p60})`;

      if (can90) {
        const p90 = calculateRangePrice(turf, selectedDate, startTime, end90, extraHourDiscount);
        const end90HHmm = end90.slice(0, 5).replace(':', '');
        buttons.push({
          id: `CONFIRM_RANGE_${selectedDate}_${turf.id}_${startHHmm}_${end90HHmm}`,
          title: `⏱️ 1.5 hr (₹${p90})`.slice(0, 20),
        });
        detailsLines += `\n• *1.5 hrs:* ${formatTime12h(startTime)} – ${formatTime12h(end90)} (₹${p90})`;
      }
      if (can120) {
        const p120 = calculateRangePrice(turf, selectedDate, startTime, end120, extraHourDiscount);
        const end120HHmm = end120.slice(0, 5).replace(':', '');
        buttons.push({
          id: `CONFIRM_RANGE_${selectedDate}_${turf.id}_${startHHmm}_${end120HHmm}`,
          title: `⏱️ 2 hrs (₹${p120})`.slice(0, 20),
        });
        detailsLines += `\n• *2 hrs:* ${formatTime12h(startTime)} – ${formatTime12h(end120)} (₹${p120})`;
      }

      const meta = getSportMeta(turf);
      return sendInteractiveButtons({
        to: from,
        headerText: `${meta.emoji} Choose Match Duration`.slice(0, 60),
        bodyText: `Starting at *${formatTime12h(startTime)}* on *${formatDisplayDate(selectedDate)}* for *${meta.displayName}*:\n\n${detailsLines}\n\n👇 *Tap your preferred duration to generate UPI QR:*`,
        buttons: buttons.slice(0, 3),
      });
    }

    // Otherwise immediately proceed with 1 hr booking
    const resolved = await findOrCreateBookableSlot(pool, {
      turfId: turf.id,
      date: selectedDate,
      startTime,
      endTime,
      tableNumber: 1,
      isManual: false,
    });
    if (resolved.error) {
      return sendTextMessage({ to: from, text: `⚠️ ${resolved.error}` });
    }
    return initiateSlotBooking({ from, slotId: resolved.slot.id, userName });
  }

  if (payload.startsWith('BOOK_SLOT_')) {
    const slotId = payload.replace('BOOK_SLOT_', '');
    return initiateSlotBooking({ from, slotId, userName });
  }

  // ----------------------------------------------------
  // B0. Handle Session / Time Band Picker Request (e.g. SESSION_PICKER_2026-11-12_<idOrType>)
  // ----------------------------------------------------
  if (payload.startsWith('SESSION_PICKER_')) {
    const rest = payload.replace('SESSION_PICKER_', '');
    const sep = rest.indexOf('_');
    const selectedDate = sep !== -1 ? rest.slice(0, sep) : rest;
    const facilityType = (sep !== -1 ? rest.slice(sep + 1) : '') || 'cricket';

    const result = await getAvailableSlotsForDate(facilityType, selectedDate, null);
    if (result.isClosed) {
      return sendSlotsListMenu({ to: from, facilityType: result.turfId || facilityType, date: selectedDate, timeBand: null, result });
    }
    return sendTimeBandPrompt({ to: from, facilityType: result.turfId || facilityType, date: selectedDate, counts: result.counts, result });
  }

  // ----------------------------------------------------
  // B1. Handle Time Band Selection Click (e.g. BAND_2026-11-12_<idOrType>_night)
  // ----------------------------------------------------
  if (payload.startsWith('BAND_')) {
    const rest = payload.replace('BAND_', '');
    const firstSep = rest.indexOf('_');
    const lastSep = rest.lastIndexOf('_');
    const selectedDate = firstSep !== -1 ? rest.slice(0, firstSep) : rest;
    const facilityType = (firstSep !== -1 && lastSep > firstSep ? rest.slice(firstSep + 1, lastSep) : '') || 'cricket';
    const timeBand = (lastSep !== -1 ? rest.slice(lastSep + 1) : '') || 'night';

    const result = await getAvailableSlotsForDate(facilityType, selectedDate, timeBand);
    return sendSlotsListMenu({ to: from, facilityType: result.turfId || facilityType, date: selectedDate, timeBand, result });
  }

  // ----------------------------------------------------
  // B2. Handle Date Picker List Request (e.g. DATE_PICKER_<idOrType>)
  // ----------------------------------------------------
  if (payload.startsWith('DATE_PICKER_')) {
    const facilityType = payload.replace('DATE_PICKER_', '').trim();
    return sendDateListMenu({ to: from, facilityType });
  }

  // ----------------------------------------------------
  // B3. Handle Date Selection Click (e.g. DATE_2026-11-12_<idOrType>)
  // ----------------------------------------------------
  if (payload.startsWith('DATE_')) {
    const rest = payload.replace('DATE_', '');
    const sep = rest.indexOf('_');
    const selectedDate = sep !== -1 ? rest.slice(0, sep) : rest;
    const facilityType = (sep !== -1 ? rest.slice(sep + 1) : '') || 'cricket';

    const result = await getAvailableSlotsForDate(facilityType, selectedDate, null);
    const resolvedRef = result.turfId || facilityType;

    if (result.isClosed) {
      return sendSlotsListMenu({ to: from, facilityType: resolvedRef, date: selectedDate, timeBand: null, result });
    }

    if (!result.slots || result.slots.length === 0) {
      const resolvedMeta = result.sportMeta || (await resolveFacilityMeta(resolvedRef)).meta;
      const dateFormatted = formatDisplayDate(selectedDate);
      const activeSports = await getActiveFacilities();
      const otherSportBtn = buildOtherSportButton(activeSports, resolvedRef);
      return sendInteractiveButtons({
        to: from,
        headerText: resolvedMeta.displayName.substring(0, 60),
        bodyText: `No vacant slots available for *${resolvedMeta.displayName}* on *${dateFormatted}*.\n\nWould you like to pick another date or check another sport?`,
        buttons: [
          { id: `DATE_PICKER_${resolvedRef}`, title: '🗓️ Pick Another Date' },
          ...(otherSportBtn ? [otherSportBtn] : []),
          { id: 'BTN_STAFF', title: '👤 Talk to Desk' },
        ],
      });
    }

    // If available slots > 10, present Option 3: 3 Time Bands
    if (result.slots.length > 10) {
      return sendTimeBandPrompt({ to: from, facilityType: resolvedRef, date: selectedDate, counts: result.counts, result });
    }

    // If 10 or fewer slots, display them directly in the list
    return sendSlotsListMenu({ to: from, facilityType: resolvedRef, date: selectedDate, timeBand: null, result });
  }

  // ----------------------------------------------------
  // C. Handle standalone UPI Ref ID (last 4 digits or full) sent without active session
  // ----------------------------------------------------
  const standaloneUtrMatch = (text || '').match(/\b\d{4,18}\b/);
  if (standaloneUtrMatch && !activeSession) {
    const customerPhone = normalizeTo10Digits(from);
    const recentBooking = await pool.query(`
      SELECT b.id, b.status, s.start_time, s.end_time, t.name as turf_name
      FROM bookings b
      JOIN users u ON b.user_id = u.id
      JOIN slots s ON b.slot_id = s.id
      JOIN turfs t ON s.turf_id = t.id
      WHERE u.phone = $1 AND b.status = 'pending_verification'
      ORDER BY b.created_at DESC LIMIT 1
    `, [customerPhone]);

    if (recentBooking.rows.length > 0) {
      const b = recentBooking.rows[0];
      return sendTextMessage({
        to: from,
        text: `✅ We already have your booking (#${b.id.substring(0, 8).toUpperCase()} for ${b.turf_name}) under verification!\n\nOur arena manager is reviewing your UPI transaction. You will receive your confirmation ticket shortly.`,
      });
    }

    const activeSports = await getActiveFacilities();
    return sendInteractiveButtons({
      to: from,
      headerText: 'UPI Ref ID Received',
      bodyText: `We received UPI Ref ID (*${standaloneUtrMatch[0]}*), but no active slot reservation was found.\n\nPlease pick a slot first to link your payment:`,
      buttons: buildSportActionButtons(activeSports, { includeStaff: true }),
    });
  }

  // ----------------------------------------------------
  // D. Dynamic Sport Slots Handler (Active DB Sports + Legacy Button Support)
  // ----------------------------------------------------
  const activeFacilities = await getActiveFacilities();
  const matchedSport = payload === 'BTN_CRICKET_SLOTS'
    ? await findFacilityByRef('cricket', activeFacilities)
    : payload === 'BTN_FOOTBALL_SLOTS'
      ? await findFacilityByRef('football', activeFacilities)
      : detectSportFromText(normalizedText, activeFacilities);

  if (matchedSport) {
    const naturalDate = parseNaturalDate(normalizedText);
    const timeBand = parseTimeBand(normalizedText);
    const timeRange = parseNaturalTimeRange(normalizedText);
    return sendSlotsForFacility({
      to: from,
      facilityRef: matchedSport.id,
      naturalDate,
      timeBand,
      timeRange,
      userName,
    });
  }

  // ----------------------------------------------------
  // F. Common User Intents (Thank you, Slot inquiries, Generic questions)
  // ----------------------------------------------------
  // F1: Thank you / Appreciation
  if (
    normalizedText.includes('thanks') ||
    normalizedText.includes('thx') ||
    normalizedText.includes('dhanyawad') ||
    normalizedText.includes('shukriya') || 
    normalizedText.includes('thank you')
  ) {
    const thanksMsg =
`You're very welcome! 🙌 We look forward to hosting your squad at *Shri Trimurti Fitness Club*! 🏆

Need to check other times or book another session? Choose an option below:`;

    return sendInteractiveButtons({
      to: from,
      headerText: 'Shri Trimurti Fitness Club',
      bodyText: thanksMsg,
      buttons: buildSportActionButtons(activeFacilities, { includeLocation: true }),
    });
  }

  // F2: General Slot / Timing / Booking inquiry
  if (
    normalizedText.includes('slot') ||
    normalizedText.includes('time') ||
    normalizedText.includes('timing') ||
    normalizedText.includes('available') ||
    normalizedText.includes('book') ||
    normalizedText.includes('aaj') ||
    normalizedText.includes('kal') ||
    normalizedText.includes('tomorrow')
  ) {
    if (activeFacilities.length > 2) {
      return sendSportSelectionMenu({
        to: from,
        facilities: activeFacilities,
        headerText: '🏟️ Check Live Slots',
        bodyText: 'Which sport would you like to check today?\n\nSelect a sport below to view real-time vacant slots and reserve directly with our official UPI QR code:',
      });
    }
    return sendInteractiveButtons({
      to: from,
      headerText: 'Check Live Slots',
      bodyText:
        'Which sport would you like to check today?\n\nTap below to view real-time vacant slots and reserve directly with our official UPI QR code:',
      buttons: buildSportActionButtons(activeFacilities, { includePricing: true }),
    });
  }

  // ----------------------------------------------------
  // G. Pricing & Rates Handler
  // ----------------------------------------------------
  if (
    payload === 'BTN_PRICING' ||
    normalizedText.includes('price') ||
    normalizedText.includes('rate') ||
    normalizedText.includes('cost') ||
    normalizedText.includes('charges')
  ) {
    const details = await getDynamicFacilityDetails();

    let turfSections = '';
    for (const t of details.turfs) {
      const meta = getSportMeta(t);
      const dayRate = Math.round(Number(t.weekday_day_price || 700));
      const nightWeekday = Math.round(Number(t.weekday_night_price || 900));
      const nightWeekend = Math.round(Number(t.weekend_night_price || 1000));
      const nightRateStr = nightWeekday === nightWeekend
        ? `*₹${nightWeekday} / hr*`
        : `*₹${nightWeekday}* (Mon-Fri) • *₹${nightWeekend}* (Sat-Sun)`;

      if (t.pricing_model === 'hourly') {
        turfSections += `\n${meta.emoji} *${meta.displayName}:*
• Hourly Rate (${details.openStr} - ${details.closeStr}): *₹${dayRate} / hr* (${t.table_count || 1} table(s))\n`;
      } else {
        turfSections += `\n${meta.emoji} *${meta.displayName}:*
• Day Slots (${details.openStr} - 6:00 PM): *₹${dayRate} / hr*
• Floodlit Night (6:00 PM - ${details.closeStr}): ${nightRateStr}`;

        if (t.facility_type?.toLowerCase().includes('cricket')) {
          turfSections += `\n• _Includes premium cricket bats, leather/tennis balls & stumps._\n`;
        } else if (t.facility_type?.toLowerCase().includes('football')) {
          turfSections += `\n• _Includes official match footballs, goals & bibs._\n`;
        } else {
          turfSections += `\n`;
        }
      }
    }

    const pricingMsg =
`💰 *OFFICIAL FITNESS CLUB PRICING & AMENITIES*
${turfSections}
🚗 *Amenities:*
• Free on-site vehicle parking
• Covered player dugout & spectator lounge
• Purified drinking water & chilled energy drinks

Ready to play?`;

    return sendInteractiveButtons({
      to: from,
      headerText: 'Pricing & Amenities',
      bodyText: pricingMsg,
      buttons: buildSportActionButtons(details.turfs, { includeLocation: true }),
    });
  }

  // ----------------------------------------------------
  // H. Location & Directions Handler
  // ----------------------------------------------------
  if (
    payload === 'BTN_LOCATION' ||
    normalizedText.includes('location') ||
    normalizedText.includes('address') ||
    normalizedText.includes('map') ||
    normalizedText.includes('directions') ||
    normalizedText.includes('where') ||
    normalizedText.includes('timing') ||
    normalizedText.includes('hours')
  ) {
    const details = await getDynamicFacilityDetails();
    const settings = await settingsService.getLiveSettings();
    const locationMsg =
`📍 *Shri Trimurti Fitness Club LOCATION & TIMINGS*

📌 *Address:*
${settings.address}

⏰ *Operating Hours:*
${settings.working_hours || details.operatingHoursStr}

🗺️ *Google Maps Directions:*
${settings.google_maps_url}

📞 *Fitness Club Phone:* ${settings.phone}`;

    return sendInteractiveButtons({
      to: from,
      headerText: 'Fitness Club Info',
      bodyText: locationMsg,
      buttons: buildSportActionButtons(details.turfs, { includeStaff: true, bookButtonTitle: '🏟️ Check Slots' }),
    });
  }

  // ----------------------------------------------------
  // I. Human Staff / Manager Escalation Handler
  // ----------------------------------------------------
  if (
    payload === 'BTN_STAFF' ||
    normalizedText.includes('manager') ||
    normalizedText.includes('call') ||
    normalizedText.includes('human') ||
    normalizedText.includes('contact') ||
    normalizedText.includes('tournament') ||
    normalizedText.includes('corporate')
  ) {
    const staffMsg =
`👤 *CLUB MANAGEMENT SUPPORT*

Our desk team is ready to assist you!

📞 *Direct Call:* +91 9595153006
💬 *WhatsApp:* +91 9595153006
✉️ *Email:* shritrimurtifitness@gmail.com

For corporate events, full-day tournaments, or recurring league bookings, please call the number above or let us know your preferred date and squad size right here.`;

    return sendTextMessage({
      to: from,
      text: staffMsg,
    });
  }

  // ----------------------------------------------------
  // J. Default / Welcome Greeting Menu
  // ----------------------------------------------------
  const sportLabels = activeFacilities.map((f) => getSportMeta(f).name);
  const sportsLine = sportLabels.length > 1
    ? `${sportLabels.slice(0, -1).join(', ')} & ${sportLabels[sportLabels.length - 1]}`
    : (sportLabels[0] || 'Cricket & Football');
  const sportEmojis = activeFacilities.slice(0, 4).map((f) => getSportMeta(f).emoji).join('') || '🏏⚽';

  const welcomeMsg =
`Welcome to *Shri Trimurti Fitness Club*! ${sportEmojis}

Koparde's premier floodlit venue for ${sportsLine}.

Book your slot directly here on WhatsApp with instant UPI payment, or check live availability below:`;

  return sendInteractiveButtons({
    to: from,
    headerText: 'Shri Trimurti Fitness Club',
    bodyText: welcomeMsg,
    buttons: buildSportActionButtons(activeFacilities, { includePricing: true }),
  });
}

module.exports = {
  getTodayAvailableSlots,
  getAvailableSlotsForDate,
  getDynamicFacilityDetails,
  initiateSlotBooking,
  handleUtrSubmission,
  handleIncomingMessage,
  setBookingSession,
  getBookingSession,
  clearBookingSession,
};
