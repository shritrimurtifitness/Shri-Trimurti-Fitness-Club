const axios = require('axios');
const pool = require('../config/db');
const { toWhatsAppPhone } = require('../utils/phone');
const settingsService = require('./settingsService');

/**
 * Normalizes a phone number to standard international format (e.g. 919595153006)
 */
function normalizePhone(phone) {
  return toWhatsAppPhone(phone);
}

/**
 * Sends a plain text message using WhatsApp Cloud API (Free within 24-hr customer window).
 */
async function sendTextMessage({ to, text, previewUrl = false }) {
  const phone = normalizePhone(to);
  if (!process.env.WHATSAPP_TOKEN || !process.env.PHONE_NUMBER_ID) {
    console.log(`[WHATSAPP MOCK TEXT] To: ${phone}\nMessage: ${text}`);
    return { success: true, mock: true };
  }

  // Prevent sending to bot's own number (Meta Error 100 Invalid parameter)
  const botNumber = (process.env.WHATSAPP_BOT_NUMBER || '919595153006').replace(/\D/g, '');
  if (phone === botNumber) {
    console.warn(`[WHATSAPP SKIPPED] Cannot send message to bot's own number (${phone}). Ensure ADMIN_NOTIFICATION_PHONE is set to admin's personal number.`);
    return { success: false, skipped: true, error: 'Cannot send message to bot own number' };
  }

  const payload = {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: phone,
    type: 'text',
    text: {
      preview_url: previewUrl,
      body: text,
    },
  };

  try {
    const res = await axios.post(
      `https://graph.facebook.com/v21.0/${process.env.PHONE_NUMBER_ID}/messages`,
      payload,
      {
        headers: {
          Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`,
          'Content-Type': 'application/json',
        },
      }
    );
    return { success: true, data: res.data };
  } catch (err) {
    const errorData = err.response ? err.response.data : { message: err.message };
    console.error(`[WHATSAPP ERROR] sendTextMessage to ${phone}:`, JSON.stringify(errorData));
    return { success: false, error: errorData };
  }
}

/**
 * Sends an image message with optional caption using WhatsApp Cloud API.
 */
async function sendImageMessage({ to, imageUrl, caption = '' }) {
  const phone = normalizePhone(to);
  if (!process.env.WHATSAPP_TOKEN || !process.env.PHONE_NUMBER_ID) {
    console.log(`[WHATSAPP MOCK IMAGE] To: ${phone}\nImage: ${imageUrl}\nCaption: ${caption}`);
    return { success: true, mock: true };
  }

  // Prevent sending to bot's own number (Meta Error 100 Invalid parameter)
  const botNumber = (process.env.WHATSAPP_BOT_NUMBER || '919595153006').replace(/\D/g, '');
  if (phone === botNumber) {
    console.warn(`[WHATSAPP SKIPPED] Cannot send image to bot's own number (${phone}).`);
    return { success: false, skipped: true, error: 'Cannot send message to bot own number' };
  }

  const payload = {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: phone,
    type: 'image',
    image: {
      link: imageUrl,
      caption: caption,
    },
  };

  try {
    const res = await axios.post(
      `https://graph.facebook.com/v21.0/${process.env.PHONE_NUMBER_ID}/messages`,
      payload,
      {
        headers: {
          Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`,
          'Content-Type': 'application/json',
        },
      }
    );
    return { success: true, data: res.data };
  } catch (err) {
    const errorData = err.response ? err.response.data : { message: err.message };
    console.error(`[WHATSAPP ERROR] sendImageMessage to ${phone}:`, JSON.stringify(errorData));
    return { success: false, error: errorData };
  }
}

/**
 * Sends an interactive Quick-Reply Buttons message (up to 3 buttons).
 * @param {Object} args
 * @param {string} args.to - Destination phone
 * @param {string} args.bodyText - Main message body
 * @param {Array<{id: string, title: string}>} args.buttons - Up to 3 buttons
 * @param {string} [args.headerText] - Optional header
 * @param {string} [args.footerText] - Optional footer
 */
async function sendInteractiveButtons({ to, bodyText, buttons = [], headerText = '', footerText = 'SHRI TRIMURTI FITNESS CLUB' }) {
  const phone = normalizePhone(to);
  if (!process.env.WHATSAPP_TOKEN || !process.env.PHONE_NUMBER_ID) {
    console.log(`[WHATSAPP MOCK BUTTONS] To: ${phone}\nHeader: ${headerText}\nBody: ${bodyText}\nButtons:`, buttons);
    return { success: true, mock: true };
  }

  // Prevent sending to bot's own number (Meta Error 100 Invalid parameter)
  const botNumber = (process.env.WHATSAPP_BOT_NUMBER || '919595153006').replace(/\D/g, '');
  if (phone === botNumber) {
    console.warn(`[WHATSAPP SKIPPED] Cannot send buttons to bot's own number (${phone}).`);
    return { success: false, skipped: true, error: 'Cannot send message to bot own number' };
  }

  const payload = {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: phone,
    type: 'interactive',
    interactive: {
      type: 'button',
      body: { text: bodyText },
      action: {
        buttons: buttons.slice(0, 3).map((b) => ({
          type: 'reply',
          reply: {
            id: b.id,
            title: b.title.slice(0, 20), // Meta limit: 20 chars max for button title
          },
        })),
      },
    },
  };

  if (headerText) {
    payload.interactive.header = { type: 'text', text: headerText };
  }
  if (footerText) {
    payload.interactive.footer = { text: footerText };
  }

  try {
    const res = await axios.post(
      `https://graph.facebook.com/v21.0/${process.env.PHONE_NUMBER_ID}/messages`,
      payload,
      {
        headers: {
          Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`,
          'Content-Type': 'application/json',
        },
      }
    );
    return { success: true, data: res.data };
  } catch (err) {
    const errorData = err.response ? err.response.data : { message: err.message };
    console.error(`[WHATSAPP ERROR] sendInteractiveButtons to ${phone}:`, JSON.stringify(errorData));
    return { success: false, error: errorData };
  }
}

/**
 * Sends an interactive List Menu message (up to 10 options across sections).
 */
async function sendInteractiveList({ to, bodyText, buttonTitle = 'View Options', sections = [], headerText = '', footerText = 'SHRI TRIMURTI FITNESS CLUB' }) {
  const phone = normalizePhone(to);
  if (!process.env.WHATSAPP_TOKEN || !process.env.PHONE_NUMBER_ID) {
    console.log(`[WHATSAPP MOCK LIST] To: ${phone}\nBody: ${bodyText}\nSections:`, JSON.stringify(sections));
    return { success: true, mock: true };
  }

  const payload = {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: phone,
    type: 'interactive',
    interactive: {
      type: 'list',
      body: { text: bodyText },
      action: {
        button: buttonTitle.slice(0, 20),
        sections: sections,
      },
    },
  };

  if (headerText) {
    payload.interactive.header = { type: 'text', text: headerText };
  }
  if (footerText) {
    payload.interactive.footer = { text: footerText };
  }

  try {
    const res = await axios.post(
      `https://graph.facebook.com/v21.0/${process.env.PHONE_NUMBER_ID}/messages`,
      payload,
      {
        headers: {
          Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`,
          'Content-Type': 'application/json',
        },
      }
    );
    return { success: true, data: res.data };
  } catch (err) {
    const errorData = err.response ? err.response.data : { message: err.message };
    console.error(`[WHATSAPP ERROR] sendInteractiveList to ${phone}:`, JSON.stringify(errorData));
    return { success: false, error: errorData };
  }
}

const TEMPLATE_PURPOSE_MAP = {
  turf_booking_confirmed: 'Booking Confirmation',
  turf_booking_pay_at_turf: 'Pay-at-Turf Confirmation',
  turf_booking_rescheduled: 'Booking Rescheduled',
  turf_booking_cancelled: 'Booking Cancellation',
  booking_received: 'Booking Pending Receipt',
  match_feedback: 'Post-Match Feedback',
  turf_matchday_reminder: 'Matchday Reminder',
  admin_daily_summary_v2: 'Daily Admin Digest',
  admin_daily_booking_summary: 'Daily Admin Digest',
  otp_auth: 'Login OTP',
  trimurti_missed_call: 'Missed Call Follow-up',
  turf_reengagement_offer: 'Player Re-engagement',
  weekly_bi_summary: 'Weekly BI Summary',
};

function getTemplatePurpose(templateName) {
  if (!templateName) return 'WhatsApp Template';
  if (TEMPLATE_PURPOSE_MAP[templateName]) return TEMPLATE_PURPOSE_MAP[templateName];
  return String(templateName)
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Sends a pre-approved WhatsApp Template Message (for outbound notifications outside 24h window).
 */
async function sendWhatsAppMessage({
  phone,
  template_name,
  params = [],
  quickReplyPayloads = [],
  languageCode = 'en',
  recipientName = null,
  purpose = null,
}) {
  const formattedPhone = normalizePhone(phone);
  const resolvedPurpose = purpose || getTemplatePurpose(template_name);

  if (!process.env.WHATSAPP_TOKEN || !process.env.PHONE_NUMBER_ID) {
    console.log(`[WHATSAPP MOCK TEMPLATE] To: ${formattedPhone}, Template: ${template_name}, Params:`, params);
    return { success: true, mock: true };
  }

  // Prevent sending to bot's own number (Meta Error 100 Invalid parameter)
  const botNumber = (process.env.WHATSAPP_BOT_NUMBER || '919595153006').replace(/\D/g, '');
  if (formattedPhone === botNumber) {
    console.warn(`[WHATSAPP SKIPPED] Cannot send template to bot's own number (${formattedPhone}).`);
    return { success: false, skipped: true, error: 'Cannot send template to bot own number' };
  }

  let logId = null;
  try {
    const logRes = await pool.query(
      `INSERT INTO whatsapp_logs (phone, template_name, status, recipient_name, purpose, params)
       VALUES ($1, $2, 'pending', $3, $4, $5) RETURNING id`,
      [formattedPhone, template_name, recipientName || null, resolvedPurpose, JSON.stringify(params || [])]
    );
    logId = logRes.rows[0].id;
  } catch (dbErr) {
    console.error("Failed to insert initial whatsapp_log:", dbErr.message);
  }

  const components = [];
  if (params.length > 0) {
    components.push({
      type: 'body',
      parameters: params.map((p) => ({
        type: 'text',
        text: String(p),
      })),
    });
  }

  if (quickReplyPayloads && quickReplyPayloads.length > 0) {
    quickReplyPayloads.forEach((btnPayload, index) => {
      components.push({
        type: 'button',
        sub_type: 'quick_reply',
        index: String(index),
        parameters: [
          {
            type: 'payload',
            payload: btnPayload,
          },
        ],
      });
    });
  }

  const attemptSend = async (lang) => {
    const payload = {
      messaging_product: 'whatsapp',
      to: formattedPhone,
      type: 'template',
      template: {
        name: template_name,
        language: { code: lang },
        ...(components.length > 0 ? { components } : {}),
      },
    };

    return axios.post(
      `https://graph.facebook.com/v21.0/${process.env.PHONE_NUMBER_ID}/messages`,
      payload,
      {
        headers: {
          Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`,
          'Content-Type': 'application/json',
        },
      }
    );
  };

  try {
    let response;
    try {
      response = await attemptSend(languageCode);
    } catch (primaryErr) {
      const errSubcode = primaryErr.response?.data?.error?.error_subcode;
      const errMsg = primaryErr.response?.data?.error?.message || '';
      // If template was registered with a different English locale (e.g. en_US vs en), retry once
      if (errSubcode === 132001 || errMsg.includes('specified language') || errMsg.includes('does not exist')) {
        const fallbackLang = languageCode === 'en' ? 'en_US' : 'en';
        console.log(`[WHATSAPP TEMPLATE RETRY] Retrying ${template_name} with fallback language ${fallbackLang}`);
        response = await attemptSend(fallbackLang);
      } else {
        throw primaryErr;
      }
    }

    const wamid = response.data?.messages?.[0]?.id || null;
    if (logId) {
      await pool.query(
        `UPDATE whatsapp_logs SET status = 'sent', wamid = $1, response = $2 WHERE id = $3`,
        [wamid, JSON.stringify(response.data), logId]
      );
    }
    return { success: true, data: response.data };
  } catch (error) {
    const errorData = error.response ? error.response.data : { message: error.message };
    const errText = errorData?.error?.error_data?.details || errorData?.error?.message || errorData?.message || 'WhatsApp API error';
    console.error(`WhatsApp API Error [${template_name} to ${formattedPhone}]:`, JSON.stringify(errorData));

    if (logId) {
      await pool.query(
        `UPDATE whatsapp_logs SET status = 'failed', error_message = $1, response = $2 WHERE id = $3`,
        [String(errText).slice(0, 500), JSON.stringify(errorData), logId]
      );
    }
    return { success: false, error: errorData };
  }
}

/**
 * Handles missed calls:
 * 1. Sanitizes phone to 10-digit / international 91 format.
 * 2. Checks cooldown (12 hours) so repeat callers don't get spammed and to save Meta costs.
 * 3. Sends the approved Meta template message (`trimurti_missed_call`).
 * 4. Records the lead and result in `missed_calls` table.
 */
async function sendMissedCallNotification({ phone, template_name = 'trimurti_missed_call' }) {
  const formattedPhone = normalizePhone(phone);
  if (!formattedPhone || formattedPhone.length < 10) {
    return { success: false, error: 'Invalid phone number' };
  }

  // 1. Ensure missed_calls table exists
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS missed_calls (
        id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
        phone VARCHAR(25) NOT NULL,
        status VARCHAR(50) DEFAULT 'pending',
        template_name VARCHAR(100),
        response JSONB,
        created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_missed_calls_phone_time ON missed_calls(phone, created_at DESC);
    `);
  } catch (tableErr) {
    console.warn('[MISSED CALL DB INIT]', tableErr.message);
  }

  // 2. Cooldown check: Has a message already been sent to this number in the last 12 hours?
  try {
    const cooldownRes = await pool.query(
      `SELECT id, created_at FROM missed_calls 
       WHERE phone = $1 
         AND status = 'sent' 
         AND created_at > NOW() - INTERVAL '12 hours' 
       ORDER BY created_at DESC LIMIT 1`,
      [formattedPhone]
    );

    if (cooldownRes.rows.length > 0) {
      console.log(`[MISSED CALL] Cooldown active for ${formattedPhone}. Skipping WhatsApp notification.`);
      await pool.query(
        `INSERT INTO missed_calls (phone, status, template_name, response) 
         VALUES ($1, 'cooldown_skipped', $2, $3)`,
        [formattedPhone, template_name, JSON.stringify({ reason: '12h cooldown active' })]
      );
      return {
        success: true,
        cooldown: true,
        phone: formattedPhone,
        message: 'Missed call logged. WhatsApp skipped due to 12h cooldown.',
      };
    }
  } catch (cdErr) {
    console.error('[MISSED CALL COOLDOWN CHECK ERROR]', cdErr.message);
  }

  // 3. Send WhatsApp template message
  const result = await sendWhatsAppMessage({
    phone: formattedPhone,
    template_name,
    params: [],
    languageCode: 'en',
  });

  // 4. Record lead outcome in database
  try {
    await pool.query(
      `INSERT INTO missed_calls (phone, status, template_name, response) 
       VALUES ($1, $2, $3, $4)`,
      [
        formattedPhone,
        result.success ? 'sent' : 'failed',
        template_name,
        JSON.stringify(result.data || result.error || {}),
      ]
    );
  } catch (saveErr) {
    console.error('[MISSED CALL SAVE ERROR]', saveErr.message);
  }

  return {
    ...result,
    phone: formattedPhone,
  };
}

/**
 * Sends a structured booking confirmation receipt ticket to the customer via WhatsApp,
 * including their official Gate Entry Pass QR code image.
 */
async function sendBookingConfirmationTicket({ 
  phone, 
  bookingId, 
  customerName, 
  turfName, 
  date, 
  slots, 
  totalAmount, 
  utrNumber, 
  qrToken,
  paidAmount,
  remainingAmount,
  paymentMethod,
  couponCode,
  discountAmount,
  multiHourDiscount = 0,
}) {
  const formattedSlots = Array.isArray(slots) ? slots.join(', ') : slots;
  const tokenToEncode = qrToken || bookingId;
  const qrImageUrl = `https://quickchart.io/qr?text=${encodeURIComponent(tokenToEncode)}&size=600&ecLevel=H&margin=2`;

  const isFootball = /football|soccer/i.test(turfName || '');
  const sportEmoji = isFootball ? '⚽' : '🏏';
  const cleanBookingCode = bookingId ? bookingId.slice(0, 8).toUpperCase() : 'CONFIRMED';
  const discountNum = Number(discountAmount) || 0;
  const multiHourDiscountNum = Number(multiHourDiscount) || 0;
  const hasCoupon = Boolean(couponCode && discountNum > 0);
  const discountTags = [];
  if (multiHourDiscountNum > 0) discountTags.push(`Multi-Hr: -₹${multiHourDiscountNum}`);
  if (hasCoupon) discountTags.push(`Coupon ${couponCode}: -₹${discountNum}`);

  const templateFacilityLabel = discountTags.length > 0
    ? `${turfName || 'Sports Turf'} (${discountTags.join(', ')})`
    : (turfName || 'Sports Turf');
  const multiHourCaptionLine = multiHourDiscountNum > 0 ? `\n⏱️ *Multi-Hour Discount:* -₹${multiHourDiscountNum}` : '';
  const couponCaptionLine = hasCoupon ? `\n🎟️ *Coupon Applied:* ${couponCode} (-₹${discountNum})` : '';

  const qrCaption = 
`🎟️ *OFFICIAL TURF ENTRY PASS*
🏟️ *Facility:* ${turfName || 'Sports Turf'}
📅 *Date:* ${date} | ⏰ *Slot:* ${formattedSlots}
📋 *Booking ID:* #${cleanBookingCode}${multiHourCaptionLine}${couponCaptionLine}

👉 *Scan your booking pass at turf gate for check-in.*`;

  const isPayAtTurf = paymentMethod === 'pay_at_turf' || (remainingAmount !== undefined && Number(remainingAmount) > 0 && paymentMethod !== 'upi_qr' && paymentMethod !== 'upi');

  // 1. Dispatch approved Meta Utility Template FIRST (Guaranteed 24/7 delivery outside 24h customer window)
  let templateResult = null;

  // If Pay at Turf / Balance Due, attempt specialized turf_booking_pay_at_turf template first
  if (isPayAtTurf) {
    try {
      console.log(`[WHATSAPP CONFIRMATION] Attempting specialized pay_at_turf template for ${phone}`);
      templateResult = await sendWhatsAppMessage({
        phone,
        template_name: 'turf_booking_pay_at_turf',
        recipientName: customerName || 'Player',
        params: [
          customerName || 'Player',
          templateFacilityLabel,
          cleanBookingCode,
          date,
          formattedSlots,
          String(totalAmount || 0),
          String(remainingAmount ?? totalAmount ?? 0),
        ],
      });
    } catch (payTplErr) {
      console.warn('[WHATSAPP PAY AT TURF TEMPLATE FALLBACK]', payTplErr.message);
    }
  }

  // If pay_at_turf template failed or was not used, fall back to approved turf_booking_confirmed template
  if (!templateResult || !templateResult.success) {
    const confirmationTemplate = process.env.WHATSAPP_BOOKING_TEMPLATE || 'turf_booking_confirmed';
    console.log(`[WHATSAPP CONFIRMATION] Sending guaranteed template ${confirmationTemplate} to ${phone}`);
    try {
      templateResult = await sendWhatsAppMessage({
        phone,
        template_name: confirmationTemplate,
        recipientName: customerName || 'Player',
        params: [
          customerName || 'Player',
          templateFacilityLabel,
          date,
          formattedSlots,
          cleanBookingCode,
        ],
      });
    } catch (tplErr) {
      console.error('[WHATSAPP CONFIRMATION TEMPLATE ERROR]', tplErr.message);
    }
  }

  // 2. Also attempt to send rich QR entry pass image (works if customer has 24h window open)
  try {
    await sendImageMessage({
      to: phone,
      imageUrl: qrImageUrl,
      caption: qrCaption,
    });
  } catch (imgErr) {
    console.error('[WHATSAPP ENTRY PASS QR SEND ERROR]', imgErr.message);
  }

  // 3. If template succeeded, delivery is guaranteed
  if (templateResult && templateResult.success) {
    return templateResult;
  }

  // Format Payment Summary Line for fallbacks
  let paymentText = '';
  if (remainingAmount !== undefined && Number(remainingAmount) > 0) {
    paymentText = 
`💰 *Total Fee:* ₹${totalAmount}
💵 *Amount Paid:* ₹${paidAmount || 0}
⚠️ *Balance to Pay at Turf:* ₹${remainingAmount} (Due on arrival at arena desk)`;
  } else {
    paymentText = `💰 *Total Paid:* ₹${totalAmount} (Fully Paid ✅)`;
  }

  let paymentModeText = '';
  if (utrNumber) {
    paymentModeText = `💳 *UPI Ref ID:* ${utrNumber}\n`;
  } else if (paymentMethod) {
    const methodLabel = paymentMethod === 'cash' ? 'Cash at Counter'
      : paymentMethod === 'upi_qr' ? 'UPI QR'
      : paymentMethod === 'pay_at_turf' ? 'Pay at the Turf (Counter)'
      : paymentMethod === 'pay_at_desk' ? 'Pay at Desk'
      : paymentMethod.toUpperCase();
    paymentModeText = `💳 *Payment Mode:* ${methodLabel}\n`;
  }

  const settings = await settingsService.getLiveSettings();
  const playerInstructions = isPayAtTurf
    ? `⚠️ *Player Instructions:*\n1. Arrive 10–15 minutes before your scheduled slot.\n2. Settle the balance of ₹${remainingAmount || totalAmount} at the arena desk via Cash or UPI.\n3. Proper sports footwear is required on the turf.\n4. Scan your booking pass at turf gate for check-in.`
    : `⚠️ *Player Instructions:*\n1. Arrive 10–15 minutes before your scheduled slot.\n2. Proper sports footwear is required on the turf.\n3. Scan your booking pass at turf gate for check-in.`;

  const multiHourTextLine = multiHourDiscountNum > 0 ? `⏱️ *Multi-Hour Discount:* -₹${multiHourDiscountNum}\n` : '';
  const couponTextLine = hasCoupon ? `🎟️ *Coupon Applied:* ${couponCode} (-₹${discountNum})\n` : '';
  const message = 
`🎉 *BOOKING CONFIRMED — SHRI TRIMURTI FITNESS CLUB*

Hi *${customerName || 'Player'}*! Your booking is confirmed. We look forward to seeing you on the pitch! ${sportEmoji}

📋 *Booking ID:* #${cleanBookingCode}
🏟️ *Facility:* ${turfName || 'Sports Turf'}
📅 *Date:* ${date}
⏰ *Slot(s):* ${formattedSlots}
${multiHourTextLine}${couponTextLine}${paymentText}
${paymentModeText}📍 *Location:* ${settings.address}
🗺️ *Map:* ${settings.google_maps_url}

${playerInstructions}

Play Hard. Compete Better! 🔥`;

  // 4. Fallback: If template failed, try interactive buttons
  try {
    const res = await sendInteractiveButtons({
      to: phone,
      headerText: `${sportEmoji} Booking Confirmed`,
      bodyText: message,
      footerText: 'SHRI TRIMURTI FITNESS CLUB',
      buttons: [
        { id: 'BTN_LOCATION', title: '📍 Directions' },
        { id: 'BTN_STAFF', title: '📞 Call Arena' },
      ],
    });
    if (res && res.success) return res;
  } catch (btnErr) {
    console.warn('[INTERACTIVE CONFIRMATION FALLBACK]', btnErr.message);
  }

  // 5. Plain text fallback
  return sendTextMessage({ to: phone, text: message });
}

/**
 * Sends booking submitted acknowledgement to customer (Pending Admin Verification).
 * Attempts pre-approved Meta Utility template 'turf_booking_submitted' first.
 * If template is still pending approval or fails, falls back to plain text.
 */
async function sendBookingSubmittedReceipt({
  phone,
  customerName,
  turfName,
  bookingId,
  date,
  slots,
  totalAmount,
  utrNumber,
}) {
  const formattedSlots = Array.isArray(slots) ? slots.join(', ') : slots;
  const cleanBookingCode = bookingId ? bookingId.slice(0, 8).toUpperCase() : 'PENDING';
  const cleanUtr = utrNumber ? String(utrNumber).trim() : 'N/A';
  const formattedDate = date ? String(date).split('T')[0] : '';

  // 1. Try approved Meta template first
  try {
    const templateRes = await sendWhatsAppMessage({
      phone,
      template_name: 'turf_booking_submitted',
      params: [
        customerName || 'Player',
        turfName || 'Sports Turf',
        cleanBookingCode,
        formattedDate,
        formattedSlots,
        String(totalAmount || 0),
        cleanUtr,
      ],
      languageCode: 'en',
    });
    if (templateRes && templateRes.success) {
      return templateRes;
    }
  } catch (tplErr) {
    console.warn('[WHATSAPP SUBMITTED RECEIPT TEMPLATE FALLBACK]', tplErr.message);
  }

  // 2. Fall back to plain text
  const waReceipt = `📋 *BOOKING SUBMITTED!* 🏏⚽\n\n*Booking ID:* #${cleanBookingCode}\n*Turf:* ${turfName}\n*Date:* ${formattedDate}\n*Slots:* ${formattedSlots}\n*Amount Paid:* ₹${totalAmount}\n*UPI Ref ID:* ${cleanUtr}\n\n⏳ *Status:* Pending Admin Verification\nOur turf manager is verifying the payment in our bank account. Once verified, your official entry pass will be issued!`;
  return sendTextMessage({ to: phone, text: waReceipt });
}

/**
 * Sends an approved Meta Authentication OTP Template message.
 * Delivered by Meta even when the customer's 24-hour window is CLOSED.
 */
async function sendAuthOtpMessage({ to, otp }) {
  const phone = normalizePhone(to);
  if (!process.env.WHATSAPP_TOKEN || !process.env.PHONE_NUMBER_ID) {
    console.log(`[WHATSAPP MOCK AUTH OTP] To: ${phone}, OTP: ${otp}`);
    return { success: true, mock: true };
  }

  const payload = {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: phone,
    type: 'template',
    template: {
      name: 'booking_auth_code',
      language: { code: 'en_US' },
      components: [
        {
          type: 'body',
          parameters: [
            { type: 'text', text: String(otp) }
          ]
        },
        {
          type: 'button',
          sub_type: 'url',
          index: '0',
          parameters: [
            { type: 'text', text: String(otp) }
          ]
        }
      ]
    }
  };

  try {
    const res = await axios.post(
      `https://graph.facebook.com/v21.0/${process.env.PHONE_NUMBER_ID}/messages`,
      payload,
      {
        headers: {
          Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`,
          'Content-Type': 'application/json',
        },
      }
    );
    console.log(`[WHATSAPP AUTH OTP SENT] To: ${phone}, wamid: ${res.data.messages?.[0]?.id}`);
    return { success: true, data: res.data };
  } catch (err) {
    const errorData = err.response ? err.response.data : { message: err.message };
    console.error(`[WHATSAPP AUTH OTP ERROR] To ${phone}:`, JSON.stringify(errorData));
    return { success: false, error: errorData };
  }
}

/**
 * Marks an incoming WhatsApp message as read (triggers blue checkmarks).
 */
async function markMessageAsRead(messageId) {
  if (!process.env.WHATSAPP_TOKEN || !process.env.PHONE_NUMBER_ID || !messageId) {
    return { success: true, mock: true };
  }

  try {
    const res = await axios.post(
      `https://graph.facebook.com/v21.0/${process.env.PHONE_NUMBER_ID}/messages`,
      {
        messaging_product: 'whatsapp',
        status: 'read',
        message_id: messageId,
      },
      {
        headers: {
          Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`,
          'Content-Type': 'application/json',
        },
      }
    );
    return { success: true, data: res.data };
  } catch (err) {
    // Non-critical if read status fails to update
    const errorData = err.response ? err.response.data : { message: err.message };
    console.warn(`[WHATSAPP READ RECEIPT WARNING] messageId ${messageId}:`, errorData.message || JSON.stringify(errorData));
    return { success: false, error: errorData };
  }
}

/**
 * Sends a booking cancellation notification to the customer via WhatsApp:
 * 1. Tries approved Meta Utility template 'turf_booking_cancelled' (24/7 delivery outside 24h window)
 * 2. Falls back to plain text message if template is still pending approval or fails
 */
async function sendBookingCancellationNotice({
  phone,
  bookingId,
  customerName,
  turfName,
  date,
  slotTime,
  paidAmount = 0,
  paymentStatus = 'pending',
  reason = '',
}) {
  const cleanBookingCode = bookingId ? String(bookingId).slice(0, 8).toUpperCase() : 'CANCELLED';
  const paidNum = Number(paidAmount) || 0;
  const isRefundable = paidNum > 0 || paymentStatus === 'refunded' || paymentStatus === 'paid';

  let noteLine = isRefundable
    ? `Refund of ₹${paidNum} has been marked for processing.`
    : 'No advance payment was collected for this booking.';
  if (reason && String(reason).trim()) {
    noteLine += ` Reason: ${String(reason).trim()}`;
  }

  let templateResult = null;
  try {
    console.log(`[WHATSAPP CANCELLATION] Sending turf_booking_cancelled template to ${phone}`);
    templateResult = await sendWhatsAppMessage({
      phone,
      template_name: 'turf_booking_cancelled',
      params: [
        customerName || 'Player',
        cleanBookingCode,
        turfName || 'Sports Turf',
        date || '',
        slotTime || '',
        noteLine,
      ],
    });
  } catch (tplErr) {
    console.warn('[WHATSAPP CANCELLATION TEMPLATE ERROR]', tplErr.message);
  }

  if (templateResult && templateResult.success) {
    return templateResult;
  }

  const fallbackMsg =
`❌ *BOOKING CANCELLED — SHRI TRIMURTI FITNESS CLUB*

Namaskar *${customerName || 'Player'}*! Your booking *#${cleanBookingCode}* has been cancelled by the arena desk.

🏟️ *Facility:* ${turfName || 'Sports Turf'}
📅 *Date:* ${date}
⏰ *Slot:* ${slotTime}
💳 *Status:* ${noteLine}

For rebooking or refund queries, please call +91 9595153006 or visit https://shritrimurtifitnessclub.in/book`;

  return sendTextMessage({
    to: phone,
    text: fallbackMsg,
  });
}

/**
 * Sends the daily morning booking digest to an admin phone using the approved
 * Meta utility template (guaranteed 24/7 delivery) with a "View Schedule" quick-reply button,
 * falling back to plain text if the template is unavailable.
 */
async function sendAdminDailyBookingSummary({
  phone,
  dateLabel,
  totalCount,
  confirmedCount,
  pendingCount,
  totalAmount,
  totalDue,
  fallbackText,
}) {
  const tplName = process.env.ADMIN_DAILY_DIGEST_TEMPLATE || 'admin_daily_summary_v2';
  const sanitizeParam = (str, maxLen = 100) =>
    String(str ?? '0')
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/ {2,}/g, ' ')
      .trim()
      .slice(0, maxLen) || '0';

  const tplRes = await sendWhatsAppMessage({
    phone,
    template_name: tplName,
    recipientName: 'Admin',
    params: [
      sanitizeParam(dateLabel, 60),
      sanitizeParam(totalCount, 20),
      sanitizeParam(confirmedCount, 20),
      sanitizeParam(pendingCount, 20),
      sanitizeParam(totalAmount, 20),
      sanitizeParam(totalDue, 20),
    ],
    quickReplyPayloads: ['ADMIN_VIEW_TODAY_SCHEDULE'],
    languageCode: 'en',
  });

  if (tplRes && tplRes.success) {
    return tplRes;
  }

  console.warn(`[WHATSAPP DAILY DIGEST] Template ${tplName} failed for ${phone}, falling back to plain text.`);
  return sendTextMessage({
    to: phone,
    text: fallbackText,
  });
}

/**
 * Sends a Booking Rescheduled / Slot Transferred notification via the approved
 * `turf_booking_rescheduled` Meta utility template, falling back to plain text if needed.
 */
async function sendBookingRescheduledNotice({
  phone,
  bookingId,
  customerName,
  facilityName,
  previousSlotLabel,
  newSlotLabel,
  remainingAmount = 0,
}) {
  const cleanBookingCode = bookingId ? String(bookingId).slice(0, 8).toUpperCase() : 'BOOKING';
  const tplName = process.env.WHATSAPP_RESCHEDULE_TEMPLATE || 'turf_booking_rescheduled';
  const dueStr = String(Math.max(0, Math.round(Number(remainingAmount) || 0)));

  const tplRes = await sendWhatsAppMessage({
    phone,
    template_name: tplName,
    recipientName: customerName || 'Player',
    purpose: 'Booking Rescheduled',
    params: [
      customerName || 'Player',
      cleanBookingCode,
      facilityName || 'Sports Turf',
      previousSlotLabel,
      newSlotLabel,
      dueStr,
    ],
    languageCode: 'en',
  });

  if (tplRes && tplRes.success) {
    return tplRes;
  }

  const fallbackText =
`Namaskar *${customerName || 'Player'}*! Your booking *#${cleanBookingCode}* at Shri Trimurti Fitness Club has been rescheduled.

🏟️ *Facility:* ${facilityName || 'Sports Turf'}
🔄 *Previous Slot:* ${previousSlotLabel}
✅ *New Slot:* ${newSlotLabel}
💰 *Balance Due:* ₹${dueStr}

Please arrive 15 minutes before your new slot. Your existing QR Entry Pass remains valid!`;

  return sendTextMessage({
    to: phone,
    text: fallbackText,
  });
}

module.exports = {
  normalizePhone,
  getTemplatePurpose,
  TEMPLATE_PURPOSE_MAP,
  sendTextMessage,
  sendImageMessage,
  sendInteractiveButtons,
  sendInteractiveList,
  sendWhatsAppMessage,
  sendBookingSubmittedReceipt,
  sendBookingConfirmationTicket,
  sendBookingCancellationNotice,
  sendBookingRescheduledNotice,
  sendAdminDailyBookingSummary,
  sendAuthOtpMessage,
  sendMissedCallNotification,
  markMessageAsRead,
};
