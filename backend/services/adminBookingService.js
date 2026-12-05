const crypto = require('crypto');
const pool = require('../config/db');
const cache = require('../config/cache');
const mailer = require('../utils/mailer');
const whatsappService = require('./whatsapp');
const notificationScheduler = require('./notificationScheduler');
const loyaltyService = require('./loyaltyService');
const { getAdminNotificationPhones, DEFAULT_ADMIN_NOTIFICATION_PHONE } = require('../utils/phone');

/**
 * Generates an HMAC-SHA256 token for 1-tap admin action links
 */
function generateAdminActionToken(bookingId, action) {
  const secret = process.env.JWT_SECRET || 'shri-trimurti-fitness-admin-secret';
  return crypto.createHmac('sha256', secret).update(`${bookingId}:${action}`).digest('hex');
}

/**
 * Verifies the HMAC-SHA256 token securely
 */
function verifyAdminActionToken(bookingId, action, token) {
  if (!bookingId || !action || !token) return false;
  try {
    const expected = generateAdminActionToken(bookingId, action);
    const tokenStr = String(token).toLowerCase();
    if (tokenStr.length < 8) return false;
    // Compare equal-length prefix or full hash securely
    const expectedComp = expected.slice(0, tokenStr.length).toLowerCase();
    const expectedBuf = Buffer.from(expectedComp);
    const tokenBuf = Buffer.from(tokenStr);
    if (expectedBuf.length !== tokenBuf.length) return false;
    return crypto.timingSafeEqual(expectedBuf, tokenBuf);
  } catch {
    return false;
  }
}

/**
 * Validates if the given phone number belongs to an authorized club administrator
 */
async function isAuthorizedAdmin(phone) {
  if (!phone) return false;
  const rawPhone = String(phone).replace(/\D/g, '');
  const cleanPhone = rawPhone.length === 10 ? '91' + rawPhone : rawPhone;
  const phone10 = rawPhone.length === 12 && rawPhone.startsWith('91') ? rawPhone.substring(2) : rawPhone;

  const adminPhones = getAdminNotificationPhones();
  const isConfigured = adminPhones.some((p) => {
    const p10 = p.length === 12 && p.startsWith('91') ? p.substring(2) : p;
    return cleanPhone === p || phone10 === p10;
  });

  if (isConfigured) {
    return true;
  }

  try {
    const dbAdmin = await pool.query(
      "SELECT id FROM users WHERE (phone = $1 OR phone = $2) AND role IN ('admin', 'staff')",
      [cleanPhone, phone10]
    );
    return dbAdmin.rows.length > 0;
  } catch (err) {
    console.error('[IS ADMIN CHECK ERROR]', err.message);
    return false;
  }
}

/**
 * Sends a real-time WhatsApp alert to the Admin's personal number with interactive buttons
 * and 1-tap secure approval links
 */
async function notifyAdminNewBooking({ bookingId, io }) {
  try {
    const query = `
      SELECT b.*, u.name as customer_name, u.phone as customer_phone, u.email as customer_email,
             s.date, s.start_time, s.end_time, t.name as turf_name, t.facility_type
      FROM bookings b
      JOIN users u ON b.user_id = u.id
      JOIN slots s ON b.slot_id = s.id
      JOIN turfs t ON s.turf_id = t.id
      WHERE b.id = $1
    `;
    const res = await pool.query(query, [bookingId]);
    if (res.rows.length === 0) return { success: false, error: 'Booking not found' };

    const b = res.rows[0];
    const adminPhones = getAdminNotificationPhones();
    const bookingCode = b.id.substring(0, 8).toUpperCase();
    const turfName = b.turf_name || (b.facility_type === 'football' ? 'Football Turf' : 'Cricket Turf');
    const dateStr = typeof b.date === 'string' ? b.date.substring(0, 10) : new Date(b.date).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const timeStr = `${b.start_time.substring(0, 5)} - ${b.end_time.substring(0, 5)}`;
    const amount = Number(b.paid_amount) || 800;
    const utr = b.utr_number || 'N/A';

    // Generate compact 1-tap HMAC approval tokens (short 8-char signature)
    const approveToken = generateAdminActionToken(b.id, 'approve').slice(0, 8);
    const rejectToken = generateAdminActionToken(b.id, 'reject').slice(0, 8);
    const baseUrl = (process.env.FRONTEND_URL || 'https://shritrimurtifitnessclub.in').replace(/\/$/, '');
    const code = b.id.substring(0, 8).toLowerCase();
    const shortApproveUrl = `${baseUrl}/api/v/a/${code}/${approveToken}`;
    const shortRejectUrl = `${baseUrl}/api/v/r/${code}/${rejectToken}`;

    const adminAlertText =
`🚨 *NEW BOOKING ALERT — PENDING APPROVAL*

📋 *Booking ID:* #${bookingCode}
🏟️ *Facility:* ${turfName}
📅 *Date:* ${dateStr}
⏰ *Time:* ${timeStr}
👤 *Player Name:* ${b.customer_name}
📞 *Player Phone:* +${b.customer_phone || 'N/A'}
💰 *Amount Due:* ₹${amount}

💳 *Submitted UPI Ref ID:*
👉 *${utr}*

⚡ *1-Tap Quick Links:*
✅ *Approve:* ${shortApproveUrl}
❌ *Reject:* ${shortRejectUrl}`;

    for (const adminPhone of adminPhones) {
      // 1. Send approved Meta Utility Template FIRST (Guaranteed 24/7 delivery outside 24h window)
      let sendResult = await whatsappService.sendWhatsAppMessage({
        phone: adminPhone,
        template_name: 'admin_booking_alert',
        params: [
          bookingCode,
          turfName,
          dateStr,
          timeStr,
          b.customer_name,
          (b.customer_phone || '').replace(/\D/g, ''),
          String(amount),
          utr,
        ],
        quickReplyPayloads: [
          `BTN_ADMIN_APPROVE_${b.id}`,
          `BTN_ADMIN_REJECT_${b.id}`,
        ],
        languageCode: 'en',
      });

      // 2. If template failed, fall back to interactive buttons
      if (!sendResult.success) {
        console.log(`[ADMIN ALERT] Template send failed for ${adminPhone}, attempting interactive buttons...`);
        sendResult = await whatsappService.sendInteractiveButtons({
          to: adminPhone,
          headerText: 'Shri Trimurti Fitness Club',
          bodyText: adminAlertText,
          buttons: [
            { id: `BTN_ADMIN_APPROVE_${b.id}`, title: '✅ Approve Payment' },
            { id: `BTN_ADMIN_REJECT_${b.id}`, title: '❌ Reject Payment' },
          ],
        });
      }

      // 3. Fall back to plain text if both failed
      if (!sendResult.success) {
        console.log(`[ADMIN ALERT] Interactive buttons failed for ${adminPhone}, attempting plain text fallback...`);
        await whatsappService.sendTextMessage({
          to: adminPhone,
          text: adminAlertText,
        });
      }
    }

    if (io) {
      io.emit('booking_updated');
    }

    return { success: true, bookingCode, adminPhone: adminPhones[0], adminPhones };
  } catch (err) {
    console.error('[NOTIFY ADMIN ERROR]', err);
    return { success: false, error: err.message };
  }
}

/**
 * Approves a booking by ID (used by Dashboard, WhatsApp Buttons, and 1-Tap Link)
 */
async function approveBookingById({ bookingId, io, adminIdentifier = 'admin' }) {
  try {
    const query = `
      SELECT b.*, u.name as customer_name, u.email as customer_email, u.phone as customer_phone,
             s.date, s.start_time, s.end_time, s.price as slot_price, t.name as turf_name, t.facility_type
      FROM bookings b
      JOIN users u ON b.user_id = u.id
      JOIN slots s ON b.slot_id = s.id
      JOIN turfs t ON s.turf_id = t.id
      WHERE b.id = $1
    `;
    const res = await pool.query(query, [bookingId]);
    if (res.rows.length === 0) {
      return { success: false, message: 'Booking not found' };
    }

    const b = res.rows[0];
    const bookingCode = b.id.substring(0, 8).toUpperCase();
    const turfName = b.turf_name || (b.facility_type === 'football' ? 'Football Turf' : 'Cricket Turf');
    const dateFormatted = typeof b.date === 'string' ? b.date.substring(0, 10) : new Date(b.date).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const slotTime = `${b.start_time.substring(0, 5)} - ${b.end_time.substring(0, 5)}`;
    const amount = Number(b.paid_amount) || 800;

    if (b.status === 'confirmed') {
      return {
        success: true,
        alreadyProcessed: true,
        bookingCode,
        customerName: b.customer_name,
        turfName,
        dateStr: dateFormatted,
        timeStr: slotTime,
        amount,
        message: `Booking #${bookingCode} has already been approved previously.`,
      };
    }

    // 1. Update Booking Status
    await pool.query(`
      UPDATE bookings 
      SET status = 'confirmed', payment_status = 'paid', remaining_amount = 0
      WHERE id = $1
    `, [b.id]);

    // 2. Insert settled payment entry
    try {
      await pool.query(`
        INSERT INTO payments (booking_id, amount, method, is_settled)
        VALUES ($1, $2, 'upi_qr', true)
      `, [b.id, amount]);
    } catch {}

    // 3. Send WhatsApp Confirmation Entry Pass (with QR Code) to Customer
    if (b.customer_phone) {
      const { timeToMinutes, getExtraHourDiscountAmount } = require('../utils/slotOverlap');
      const durMins = Math.max(60, timeToMinutes(b.end_time) - timeToMinutes(b.start_time));
      const extraPerHr = await getExtraHourDiscountAmount();
      const multiHourDiscount = Math.floor(Math.max(0, durMins - 60) / 60) * extraPerHr;

      whatsappService.sendBookingConfirmationTicket({
        phone: b.customer_phone,
        bookingId: bookingCode,
        customerName: b.customer_name,
        turfName,
        date: dateFormatted,
        slots: [slotTime],
        totalAmount: amount,
        utrNumber: b.utr_number,
        couponCode: b.coupon_code || null,
        discountAmount: Number(b.discount_amount || 0),
        multiHourDiscount,
        qrToken: b.qr_token,
      }).catch(err => console.error('[WHATSAPP CONFIRM ERROR]', err.message));
    }

    // 4. Send Confirmation Email to Customer (if email on file)
    if (b.customer_email) {
      mailer.sendBookingConfirmed({
        email: b.customer_email,
        name: b.customer_name,
        bookingId: bookingCode,
        turfName,
        date: dateFormatted,
        slots: [slotTime],
        totalAmount: amount,
        qrToken: b.qr_token,
      }).catch(err => console.error('[MAILER ERROR on confirm]', err.message));
    }

    // 5. Schedule Automated 2-Hour Reminder and Post-Match Review Survey
    notificationScheduler.scheduleBookingNotifications({
      id: b.id,
      customer_phone: b.customer_phone,
      customer_name: b.customer_name,
      turf_name: turfName,
      date: b.date,
      start_time: b.start_time,
      end_time: b.end_time,
      reminder_sent_at: b.reminder_sent_at,
      feedback_sent_at: b.feedback_sent_at,
    });

    // 5b. Loyalty Accrual (Trimurti Coins & Milestone Check)
    try {
      await loyaltyService.accrueCoinsForBooking({ bookingId: b.id, io });
    } catch (loyaltyErr) {
      console.error('[LOYALTY ACCRUAL ERROR on approve]', loyaltyErr.message);
    }

    // 6. Clear Redis Cache & Notify Web Sockets
    await cache.delPattern('bookings:*');
    await cache.delPattern('slots:*');
    await cache.del('admin:stats');

    if (io) {
      io.emit('booking_updated');
    }

    console.log(`[ADMIN APPROVAL] Booking #${bookingCode} approved by ${adminIdentifier}`);

    return {
      success: true,
      bookingCode,
      customerName: b.customer_name,
      customerPhone: b.customer_phone,
      turfName,
      dateStr: dateFormatted,
      timeStr: slotTime,
      amount,
      utr: b.utr_number,
      message: `Booking #${bookingCode} approved successfully! Entry pass delivered to player.`,
    };
  } catch (err) {
    console.error('[APPROVE BOOKING ERROR]', err);
    return { success: false, message: 'Server error: ' + err.message };
  }
}

/**
 * Rejects a booking by ID (used by Dashboard, WhatsApp Buttons, and 1-Tap Link)
 */
async function rejectBookingById({ bookingId, io, adminIdentifier = 'admin', reason = 'Payment could not be verified' }) {
  try {
    const query = `
      SELECT b.*, u.name as customer_name, u.email as customer_email, u.phone as customer_phone,
             s.date, s.start_time, s.end_time, s.price as slot_price, t.name as turf_name, t.facility_type
      FROM bookings b
      JOIN users u ON b.user_id = u.id
      JOIN slots s ON b.slot_id = s.id
      JOIN turfs t ON s.turf_id = t.id
      WHERE b.id = $1
    `;
    const res = await pool.query(query, [bookingId]);
    if (res.rows.length === 0) {
      return { success: false, message: 'Booking not found' };
    }

    const b = res.rows[0];
    const bookingCode = b.id.substring(0, 8).toUpperCase();
    const turfName = b.turf_name || (b.facility_type === 'football' ? 'Football Turf' : 'Cricket Turf');
    const dateFormatted = typeof b.date === 'string' ? b.date.substring(0, 10) : new Date(b.date).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const slotTime = `${b.start_time.substring(0, 5)} - ${b.end_time.substring(0, 5)}`;

    if (b.status === 'rejected') {
      return {
        success: true,
        alreadyProcessed: true,
        bookingCode,
        message: `Booking #${bookingCode} is already marked as rejected.`,
      };
    }

    // 1. Update DB
    await pool.query(`
      UPDATE bookings 
      SET status = 'rejected', payment_status = 'failed'
      WHERE id = $1
    `, [b.id]);

    notificationScheduler.cancelBookingNotifications(b.id);

    // Rollback any redeemed coins or accrued points
    try {
      await loyaltyService.rollbackCoinsForBooking({ bookingId: b.id });
    } catch (loyaltyErr) {
      console.error('[LOYALTY ROLLBACK ERROR on reject]', loyaltyErr.message);
    }

    // 2. Notify customer via WhatsApp
    if (b.customer_phone) {
      const rejectMsg =
`⚠️ *Shri Trimurti Fitness Club Update*

Hi ${b.customer_name}, we were unable to verify your UPI transfer (UPI Ref ID: ${b.utr_number || 'N/A'}) for booking *#${bookingCode}* (${turfName}, ${dateFormatted} at ${slotTime}).

If you have already paid or if this was an error, please call our club desk immediately at 📞 +91 9595153006 to resolve it.`;

      whatsappService.sendTextMessage({ to: b.customer_phone, text: rejectMsg }).catch(() => {});
    }

    // 2b. Notify customer via Email if exists
    if (b.customer_email) {
      mailer.sendBookingRejected({
        email: b.customer_email,
        name: b.customer_name,
        bookingId: bookingCode,
        turfName,
        date: dateFormatted,
        reason,
      }).catch(err => console.error('[MAILER ERROR on reject]', err));
    }

    // 3. Clear Redis Cache & Notify Web Sockets
    await cache.delPattern('bookings:*');
    await cache.delPattern('slots:*');
    await cache.del('admin:stats');

    if (io) {
      io.emit('booking_updated');
    }

    console.log(`[ADMIN REJECTION] Booking #${bookingCode} rejected by ${adminIdentifier}`);

    return {
      success: true,
      bookingCode,
      customerName: b.customer_name,
      turfName,
      dateStr: dateFormatted,
      timeStr: slotTime,
      message: `Booking #${bookingCode} rejected and slot released.`,
    };
  } catch (err) {
    console.error('[REJECT BOOKING ERROR]', err);
    return { success: false, message: 'Server error: ' + err.message };
  }
}

/**
 * Renders a responsive, modern HTML page for 1-Tap browser clicks
 */
function renderAdminResultHtml({ success, alreadyProcessed, bookingCode, customerName, turfName, dateStr, timeStr, amount, utr, message }) {
  const isApproved = success && !message?.includes('rejected');
  const accentColor = isApproved ? '#10b981' : '#ef4444';
  const badgeText = isApproved ? 'CONFIRMED & ENTRY PASS DELIVERED' : 'REJECTED';
  const badgeBg = isApproved ? '#064e3b' : '#7f1d1d';
  const badgeColor = isApproved ? '#34d399' : '#f87171';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Booking Verification — Shri Trimurti Fitness Club</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
    body { background-color: #090d16; color: #f8fafc; min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 1.25rem; }
    .card { background: #111827; border: 1px solid #1f2937; border-radius: 1.25rem; max-width: 440px; width: 100%; padding: 2rem; box-shadow: 0 25px 50px -12px rgba(0,0,0,0.5); text-align: center; }
    .icon-badge { width: 4.5rem; height: 4.5rem; border-radius: 50%; background: ${badgeBg}; color: ${accentColor}; display: inline-flex; align-items: center; justify-content: center; font-size: 2.25rem; margin-bottom: 1.25rem; border: 2px solid ${accentColor}; }
    h1 { font-size: 1.35rem; font-weight: 800; margin-bottom: 0.5rem; color: #ffffff; }
    .status-pill { display: inline-block; font-size: 0.7rem; font-weight: 800; letter-spacing: 0.08em; padding: 0.35rem 0.85rem; border-radius: 9999px; background: ${badgeBg}; color: ${badgeColor}; border: 1px solid ${accentColor}; margin-bottom: 1.25rem; }
    .details { background: #1a2234; border: 1px solid #28334e; border-radius: 0.85rem; padding: 1.2rem; text-align: left; margin: 1.25rem 0; font-size: 0.875rem; }
    .row { display: flex; justify-content: space-between; padding: 0.35rem 0; }
    .label { color: #94a3b8; }
    .value { font-weight: 700; color: #ffffff; }
    .utr-val { font-family: monospace; color: #fbbf24; font-weight: bold; }
    .desc { font-size: 0.8rem; color: #94a3b8; line-height: 1.5; margin-bottom: 1.5rem; }
    .btn { display: block; width: 100%; padding: 0.85rem; background: #22c55e; color: #052e16; font-weight: 800; font-size: 0.875rem; border-radius: 0.75rem; text-decoration: none; transition: background 0.2s; }
    .btn:hover { background: #16a34a; }
  </style>
</head>
<body>
  <div class="card">
    <div class="icon-badge">${isApproved ? '✓' : '✕'}</div>
    <h1>${isApproved ? 'Booking Payment Approved!' : 'Booking Rejected'}</h1>
    <span class="status-pill">${badgeText}</span>
    
    ${bookingCode ? `
    <div class="details">
      <div class="row"><span class="label">Booking ID:</span><span class="value">#${bookingCode}</span></div>
      <div class="row"><span class="label">Facility:</span><span class="value">${turfName || 'Turf'}</span></div>
      <div class="row"><span class="label">Date:</span><span class="value">${dateStr || ''}</span></div>
      <div class="row"><span class="label">Time:</span><span class="value">${timeStr || ''}</span></div>
      <div class="row"><span class="label">Player:</span><span class="value">${customerName || ''}</span></div>
      ${amount ? `<div class="row"><span class="label">Amount:</span><span class="value">₹${amount}</span></div>` : ''}
      ${utr ? `<div class="row"><span class="label">UPI Ref ID:</span><span class="utr-val">${utr}</span></div>` : ''}
    </div>` : ''}

    <p class="desc">${message || (isApproved ? 'The player has been automatically issued their official Digital Entry Pass with QR code on WhatsApp.' : 'The slot has been released back to availability.')}</p>

    <a href="https://shritrimurtifitnessclub.in/admin/bookings" class="btn">Open Admin Dashboard</a>
  </div>
</body>
</html>`;
}

/**
 * Notifies admin about a new tournament registration via 3-tier cascade:
 * 1. Interactive buttons (works if inside 24h window)
 * 2. Meta Utility Template admin_tournament_alert (works 24/7 outside 24h window)
 * 3. Plain text fallback
 */
async function notifyAdminTournamentRegistration({ registrationId, tournamentName, teamName, captainName, captainPhone, entryFee, utrNumber, io = null }) {
  try {
    const adminPhones = getAdminNotificationPhones();
    const cleanPhone = (captainPhone || '').replace(/\D/g, '');
    const phone10 = cleanPhone.startsWith('91') && cleanPhone.length === 12 ? cleanPhone.slice(2) : cleanPhone;
    const cleanUtr = utrNumber ? String(utrNumber).trim() : 'N/A';
    const feeStr = String(entryFee || '0');

    const adminAlertText =
`🚨 *NEW TOURNAMENT REGISTRATION!*

🏆 *Tournament:* ${tournamentName}
👥 *Team:* ${teamName}
👤 *Captain:* ${captainName} (📞 +91 ${phone10})
💰 *Entry Fee:* ₹${feeStr}
💳 *Submitted UPI Ref ID:* ${cleanUtr}

Please verify payment in club bank account.`;

    for (const adminPhone of adminPhones) {
      // 1. Send approved Meta Template admin_tournament_alert FIRST (Guaranteed 24/7 delivery outside 24h window)
      let sendResult = await whatsappService.sendWhatsAppMessage({
        phone: adminPhone,
        template_name: 'admin_tournament_alert',
        params: [
          tournamentName,
          teamName,
          captainName,
          cleanPhone,
          feeStr,
          cleanUtr,
        ],
        quickReplyPayloads: [
          `BTN_TRN_APPROVE_${registrationId}`,
          `BTN_TRN_REJECT_${registrationId}`,
        ],
        languageCode: 'en',
      });

      // 2. Fall back to interactive buttons if template fails
      if (!sendResult.success) {
        console.log(`[TOURNAMENT ADMIN ALERT] Template failed for ${adminPhone}, attempting interactive buttons...`);
        sendResult = await whatsappService.sendInteractiveButtons({
          to: adminPhone,
          headerText: 'Shri Trimurti Fitness Club',
          bodyText: adminAlertText,
          buttons: [
            { id: `BTN_TRN_APPROVE_${registrationId}`, title: '✅ Approve Team' },
            { id: `BTN_TRN_REJECT_${registrationId}`, title: '❌ Reject Team' },
          ],
        });
      }

      // 3. Plain text fallback if both fail
      if (!sendResult.success) {
        console.log(`[TOURNAMENT ADMIN ALERT] Interactive buttons failed for ${adminPhone}, attempting plain text fallback...`);
        await whatsappService.sendTextMessage({
          to: adminPhone,
          text: adminAlertText,
        });
      }
    }

    return { success: true };
  } catch (err) {
    console.error('[NOTIFY ADMIN TOURNAMENT ERROR]', err);
    return { success: false, error: err.message };
  }
}

/**
 * Approves or Rejects a tournament registration by ID (used by Dashboard & WhatsApp Bot)
 */
async function processTournamentRegistrationAction({ registrationId, action, rejectionReason = '', io = null, adminIdentifier = 'admin' }) {
  try {
    if (!['approve', 'reject'].includes(action)) {
      return { success: false, message: "Action must be either 'approve' or 'reject'" };
    }

    let query, params;
    if (action === 'approve') {
      query = `UPDATE tournament_registrations 
               SET payment_status = 'paid' 
               WHERE id = $1 
               RETURNING *`;
      params = [registrationId];
    } else {
      query = `UPDATE tournament_registrations 
               SET payment_status = 'rejected', rejection_reason = $2 
               WHERE id = $1 
               RETURNING *`;
      params = [registrationId, rejectionReason || 'UPI Ref ID could not be verified'];
    }

    const result = await pool.query(query, params);
    if (result.rows.length === 0) {
      return { success: false, message: 'Tournament registration not found' };
    }

    const reg = result.rows[0];

    // Fetch tournament data
    const tRes = await pool.query('SELECT name, sport_type, entry_fee FROM tournaments WHERE id = $1', [reg.tournament_id]);
    const tData = tRes.rows[0];
    const tournamentName = tData?.name || 'Tournament';

    // Dispatch automated status email
    if (reg.email) {
      if (action === 'approve') {
        mailer.sendTournamentRegistrationConfirmed({
          email: reg.email,
          captainName: reg.captain_name,
          teamName: reg.team_name,
          tournamentName,
          entryFee: tData?.entry_fee || '0',
          registrationId: reg.id,
          sportType: tData?.sport_type
        }).catch(err => console.error('[TOURNAMENT CONFIRMATION EMAIL ERROR]', err));
      } else {
        mailer.sendTournamentRegistrationRejected({
          email: reg.email,
          captainName: reg.captain_name,
          teamName: reg.team_name,
          tournamentName,
          registrationId: reg.id,
          reason: rejectionReason
        }).catch(err => console.error('[TOURNAMENT REJECTION EMAIL ERROR]', err));
      }
    }

    // Send WhatsApp notification to Captain
    if (reg.phone) {
      const captainCleanPhone = (reg.phone || '').replace(/\D/g, '');
      const captainFormattedPhone = captainCleanPhone.startsWith('91') ? captainCleanPhone : `91${captainCleanPhone}`;

      if (action === 'approve') {
        const passMsg = 
`🏆 *TOURNAMENT REGISTRATION APPROVED!* 🏏⚽

Namaskar *${reg.captain_name}*!
Your team *${reg.team_name}* is officially confirmed for *${tournamentName}*!

📋 *Registration ID:* #${reg.id.substring(0, 8).toUpperCase()}
💰 *Entry Fee:* ₹${tData?.entry_fee || '0'} (Verified & Paid)
💳 *UPI Ref ID:* ${reg.utr_number || 'N/A'}

Our tournament committee will share match fixtures and timings soon.

Play Hard. Compete Better! 🔥
Shri Trimurti Fitness Club`;

        whatsappService.sendTextMessage({ to: captainFormattedPhone, text: passMsg }).catch(() => {});
      } else {
        const rejectMsg = 
`❌ *Tournament Registration Update - Shri Trimurti Fitness Club*

Hi *${reg.captain_name}*, we were unable to verify the UPI payment for Team *${reg.team_name}* for *${tournamentName}*.

Reason: ${rejectionReason || 'UPI Ref ID could not be verified'}

If this is a mistake or typo, please contact our tournament desk immediately at 📞 +91 9595153006.`;

        whatsappService.sendTextMessage({ to: captainFormattedPhone, text: rejectMsg }).catch(() => {});
      }
    }

    await cache.delPattern('tournaments:*');
    if (io) {
      io.emit('tournament_registration_success', { 
        tournament_id: reg.tournament_id, 
        registration_id: registrationId,
        action 
      });
    }

    return {
      success: true,
      teamName: reg.team_name,
      captainName: reg.captain_name,
      tournamentName,
      registrationId: reg.id,
      action,
      reg
    };
  } catch (err) {
    console.error('[PROCESS TOURNAMENT REGISTRATION ACTION ERROR]', err);
    return { success: false, message: err.message };
  }
}

/**
 * Queries today's (or targetDate's) active bookings and builds both structured
 * summary counts (for Meta template) and a clean mobile-friendly multi-line schedule.
 */
async function buildTodayScheduleData(targetDate = null) {
  const { formatTime12h } = require('../utils/phone');

  const dateStr = targetDate && /^\d{4}-\d{2}-\d{2}$/.test(String(targetDate))
    ? String(targetDate)
    : new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

  const res = await pool.query(`
    SELECT b.id, b.status, b.payment_status, b.paid_amount, b.remaining_amount, b.payment_mode,
           s.start_time, s.end_time, s.price as slot_price, s.table_number,
           t.name as facility_name, t.facility_type,
           u.name as customer_name, u.phone as customer_phone
    FROM bookings b
    JOIN slots s ON b.slot_id = s.id
    JOIN turfs t ON s.turf_id = t.id
    JOIN users u ON b.user_id = u.id
    WHERE s.date = $1::date
      AND b.status NOT IN ('cancelled', 'rejected')
    ORDER BY s.start_time ASC, t.name ASC
  `, [dateStr]);

  const rows = res.rows;
  const dateObj = new Date(`${dateStr}T00:00:00+05:30`);
  const dateLabel = dateObj.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });

  let totalAmount = 0;
  let totalPaid = 0;
  let totalDue = 0;
  let confirmedCount = 0;
  let pendingCount = 0;

  const formattedBlocks = rows.map((b, idx) => {
    const paid = Number(b.paid_amount || 0);
    const due = Number(b.remaining_amount || 0);
    const bookingTotal = paid + due > 0 ? paid + due : Number(b.slot_price || 0);

    totalAmount += bookingTotal;
    totalPaid += paid;
    totalDue += due;
    if (b.status === 'confirmed') confirmedCount += 1;
    else pendingCount += 1;

    const sport = b.facility_name || b.facility_type || 'Turf';
    const tbl = Number(b.table_number) > 1 ? ` #${b.table_number}` : '';
    const timeRange = `${formatTime12h(b.start_time)} – ${formatTime12h(b.end_time)}`;
    const player = b.customer_name || 'Player';
    const phoneDisplay = b.customer_phone ? ` (+91 ${b.customer_phone})` : '';
    const paymentLine = b.status === 'pending_verification'
      ? `⏳ Pending Verify • ₹${bookingTotal}`
      : due > 0
        ? `⚠️ Due at Turf: ₹${due} (Paid ₹${paid})`
        : `✅ Full Paid: ₹${bookingTotal}`;

    return `*${idx + 1}. ${timeRange}* • ${sport}${tbl}\n👤 ${player}${phoneDisplay}\n💳 ${paymentLine}`;
  });

  const scheduleText =
`📋 *TODAY'S SCHEDULE — ${dateLabel}*

📊 *Total:* ${rows.length} Booking${rows.length === 1 ? '' : 's'} (✅ ${confirmedCount}${pendingCount > 0 ? ` | ⏳ ${pendingCount}` : ''})
💰 *Value:* ₹${totalAmount} | *Paid:* ₹${totalPaid} | *Due:* ₹${totalDue}

${formattedBlocks.length > 0 ? formattedBlocks.join('\n\n') : 'No bookings scheduled for today yet.'}`;

  return {
    dateStr,
    dateLabel,
    bookingsCount: rows.length,
    confirmedCount,
    pendingCount,
    totalAmount,
    totalPaid,
    totalDue,
    scheduleText,
  };
}

/**
 * Builds and dispatches today's booking schedule digest to all configured Admin WhatsApp numbers.
 * Protected against duplicate sends per day using Redis key `admin:daily_digest:YYYY-MM-DD`.
 */
async function sendDailyBookingDigestToAdmins({ force = false, targetDate = null } = {}) {
  const cache = require('../config/cache');
  const data = await buildTodayScheduleData(targetDate);

  const lockKey = `admin:daily_digest:${data.dateStr}`;
  if (!force) {
    try {
      const alreadySent = await cache.get(lockKey);
      if (alreadySent) {
        return { success: true, skipped: true, reason: `Digest already sent for ${data.dateStr}`, date: data.dateStr };
      }
    } catch {}
  }

  const adminPhones = getAdminNotificationPhones();
  const results = [];
  for (const adminPhone of adminPhones) {
    const r = await whatsappService.sendAdminDailyBookingSummary({
      phone: adminPhone,
      dateLabel: data.dateLabel,
      totalCount: data.bookingsCount,
      confirmedCount: data.confirmedCount,
      pendingCount: data.pendingCount,
      totalAmount: data.totalAmount,
      totalDue: data.totalDue,
      fallbackText: data.scheduleText,
    });
    results.push({ phone: adminPhone, ...r });
  }

  const anySent = results.some((r) => r.success);
  if (anySent) {
    try {
      await cache.set(lockKey, 'sent', 86400);
    } catch {}
  }

  return {
    success: anySent || adminPhones.length === 0,
    date: data.dateStr,
    bookingsCount: data.bookingsCount,
    confirmedCount: data.confirmedCount,
    pendingCount: data.pendingCount,
    totalAmount: data.totalAmount,
    totalDue: data.totalDue,
    results,
  };
}

module.exports = {
  DEFAULT_ADMIN_NOTIFICATION_PHONE,
  generateAdminActionToken,
  verifyAdminActionToken,
  isAuthorizedAdmin,
  notifyAdminNewBooking,
  notifyAdminTournamentRegistration,
  processTournamentRegistrationAction,
  approveBookingById,
  rejectBookingById,
  renderAdminResultHtml,
  buildTodayScheduleData,
  sendDailyBookingDigestToAdmins,
};
