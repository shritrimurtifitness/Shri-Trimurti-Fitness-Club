const express = require('express');
const router = express.Router();
const whatsappBot = require('../services/whatsappBot');
const whatsappService = require('../services/whatsapp');
const pool = require('../config/db');
const authMiddleware = require('../middleware/auth');

// Cache to prevent duplicate processing of the same message
const processedMessages = new Set();

/**
 * Public: Meta Webhook Verification Handshake
 * Meta sends GET /api/whatsapp/webhook when registering the webhook in developer dashboard.
 */
router.get('/webhook', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  const expectedToken =
    process.env.WHATSAPP_VERIFY_TOKEN ||
    process.env.WHATSAPP_TOKEN ||
    'trimurti_arena_secret_2026';

  if (mode && token) {
    if (mode === 'subscribe' && token === expectedToken) {
      console.log('[WHATSAPP WEBHOOK] Handshake verified successfully with Meta!');
      return res.status(200).send(challenge);
    }
    console.warn('[WHATSAPP WEBHOOK] Verification token mismatch. Received:', token);
    return res.sendStatus(403);
  }
  return res.sendStatus(400);
});

/**
 * Public: Meta Webhook Incoming Message Stream
 * Meta sends POST /api/whatsapp/webhook whenever a customer sends a message or status changes.
 */
router.post('/webhook', async (req, res) => {
  // Always acknowledge immediately with 200 OK so Meta doesn't retry
  res.status(200).send('EVENT_RECEIVED');

  try {
    const body = req.body;
    if (!body || body.object !== 'whatsapp_business_account') {
      return;
    }

    const entry = body.entry?.[0];
    const change = entry?.changes?.[0];
    const value = change?.value;

    if (!value) return;

    // 1. Handle delivery status pulses (sent, delivered, read, failed)
    if (value.statuses && value.statuses.length > 0) {
      for (const statusObj of value.statuses) {
        const wamid = statusObj.id;
        const status = statusObj.status;
        const errorDetails = statusObj.errors ? ` | Error: ${JSON.stringify(statusObj.errors)}` : '';
        console.log(`[WHATSAPP STATUS] Message ${wamid} changed to: ${status}${errorDetails}`);

        if (wamid && ['sent', 'delivered', 'read', 'failed'].includes(status)) {
          const errObj = statusObj.errors?.[0];
          const errMsg = errObj
            ? `[${errObj.code || ''}] ${errObj.error_data?.details || errObj.message || errObj.title || 'Delivery failed'}`.trim()
            : null;

          // Respect status progression so a delayed 'delivered' pulse never overwrites 'read'
          const rankMap = { pending: 0, sent: 1, delivered: 2, read: 3, failed: 4 };
          const incomingRank = rankMap[status] ?? 0;

          try {
            const existing = await pool.query(
              `SELECT id, status FROM whatsapp_logs
               WHERE wamid = $1 OR response->'messages'->0->>'id' = $1
               LIMIT 1`,
              [wamid]
            );
            if (existing.rows.length > 0) {
              const row = existing.rows[0];
              const currentRank = rankMap[row.status] ?? 0;
              if (status === 'failed' || incomingRank >= currentRank) {
                await pool.query(
                  `UPDATE whatsapp_logs
                   SET status = $1,
                       wamid = COALESCE(wamid, $2),
                       error_message = COALESCE($3, error_message)
                   WHERE id = $4`,
                  [status, wamid, errMsg, row.id]
                );
              }
            }
          } catch (syncErr) {
            console.error('[WHATSAPP STATUS DB SYNC ERROR]', syncErr.message);
          }
        }
      }
      return;
    }

    // 2. Handle incoming customer messages
    if (value.messages && value.messages.length > 0) {
      const msg = value.messages[0];
      const messageId = msg.id;

      // Prevent duplicate processing
      if (processedMessages.has(messageId)) {
        return;
      }
      processedMessages.add(messageId);
      // Clean memory after 10 minutes
      setTimeout(() => processedMessages.delete(messageId), 10 * 60 * 1000);

      const from = msg.from; // Phone number of customer
      const type = msg.type; // 'text', 'interactive', 'button', etc.
      const contact = value.contacts?.[0];
      const userName = contact?.profile?.name || '';

      let textContent = '';
      let buttonPayload = '';
      let mediaId = null;
      let mimeType = null;

      if (type === 'text') {
        textContent = msg.text?.body || '';
      } else if (type === 'interactive') {
        const interactive = msg.interactive;
        if (interactive?.type === 'button_reply') {
          buttonPayload = interactive.button_reply?.id || '';
          textContent = interactive.button_reply?.title || '';
        } else if (interactive?.type === 'list_reply') {
          buttonPayload = interactive.list_reply?.id || '';
          textContent = interactive.list_reply?.title || '';
        }
      } else if (type === 'button') {
        buttonPayload = msg.button?.payload || '';
        textContent = msg.button?.text || '';
      } else if (type === 'image') {
        textContent = msg.image?.caption || 'PAYMENT_SCREENSHOT_UPLOADED';
        mediaId = msg.image?.id || null;
        mimeType = msg.image?.mime_type || 'image/jpeg';
      }

      console.log(`[WHATSAPP INCOMING] From: ${from} (${userName}) | Text: "${textContent}" | Payload: "${buttonPayload}" | MediaId: ${mediaId || 'none'}`);

      // Hand off to the Bot Engine
      await whatsappBot.handleIncomingMessage({
        from,
        text: textContent,
        buttonPayload,
        messageId,
        mediaId,
        mimeType,
        userName,
        io: req.app.get('io'),
      });
    }
  } catch (err) {
    console.error('[WHATSAPP WEBHOOK ERROR]', err.message);
  }
});

/**
 * Development & Testing Helper Route
 * Allows simulating an incoming WhatsApp message without needing Meta API keys.
 * POST /api/whatsapp/simulate
 * Body: { from: "919595153006", text: "cricket slots" }
 */
router.post('/simulate', async (req, res) => {
  try {
    const {
      from = '919595153006',
      text = 'hi',
      buttonPayload = '',
      userName = 'Test Player',
      mediaId = null,
      mimeType = 'image/jpeg',
      base64Data = null,
    } = req.body;
    const result = await whatsappBot.handleIncomingMessage({
      from,
      text,
      buttonPayload,
      userName,
      mediaId,
      mimeType,
      base64Data,
      io: req.app.get('io'),
    });
    res.json({
      success: true,
      simulatedFor: from,
      input: { text, buttonPayload },
      botResult: result,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * Missed Call Webhook Trigger
 * Called by Android phone (MacroDroid) or cloud telephony whenever an incoming call is missed.
 * POST or GET /api/whatsapp/missed-call
 * Accepts:
 *   - Header: 'x-missedcall-secret' or 'x-webhook-secret'
 *   - Query: ?secret=...&phone=...
 *   - Body: { phone: "9876543210", secret?: "..." } or raw phone string "+919876543210"
 *   - User-Agent: macrodroid/...
 */
const handleMissedCall = async (req, res) => {
  try {
    const userAgent = (req.headers['user-agent'] || '').toLowerCase();
    const isMacroDroid = userAgent.includes('macrodroid');

    const providedSecret =
      req.headers['x-missedcall-secret'] ||
      req.headers['x-webhook-secret'] ||
      req.query?.secret ||
      req.body?.secret;

    const validSecrets = [
      (process.env.MISSED_CALL_SECRET || '').trim(),
      (process.env.WHATSAPP_VERIFY_TOKEN || '').trim(),
      'trimurti_missed_call_2026',
      'trimurti_arena_secret_2026',
    ].filter(Boolean);

    const isAuthorized = isMacroDroid || (providedSecret && validSecrets.includes(providedSecret.trim()));

    if (!isAuthorized) {
      console.warn('[MISSED CALL] Unauthorized attempt. Received secret:', providedSecret, 'UA:', userAgent);
      return res.status(401).json({ error: 'Unauthorized: Invalid secret token' });
    }

    // Extract phone from all possible locations
    let rawPhone =
      req.body?.phone ||
      req.body?.from ||
      req.query?.phone ||
      req.query?.from ||
      req.body?.rawText ||
      (typeof req.body === 'string' ? req.body : null);

    if (!rawPhone && req.rawBodyText) {
      rawPhone = req.rawBodyText;
    }

    // Sanitize phone number (extract valid 10-12 digits)
    let phone = null;
    if (rawPhone) {
      const match = String(rawPhone).match(/(?:\+?91)?[6-9]\d{9}/);
      if (match) {
        phone = match[0];
      }
    }

    if (!phone) {
      return res.status(400).json({ error: 'Missing or invalid phone number in request' });
    }

    console.log(`[MISSED CALL WEBHOOK] Triggered for caller: ${phone} (Method: ${req.method}, UA: ${userAgent})`);

    const result = await whatsappService.sendMissedCallNotification({
      phone,
      template_name: process.env.WHATSAPP_MISSED_CALL_TEMPLATE || 'trimurti_missed_call',
    });

    // Notify active Admin web dashboard via Socket.io
    const io = req.app.get('io');
    if (io) {
      io.emit('missed_call', {
        phone: result.phone || phone,
        status: result.status || (result.success ? 'sent' : 'failed'),
        cooldown: !!result.cooldown,
        timestamp: new Date().toISOString(),
      });
    }

    return res.status(200).json({
      success: true,
      lead: result,
    });
  } catch (err) {
    console.error('[MISSED CALL ROUTE ERROR]', err.message);
    return res.status(500).json({ error: err.message });
  }
};

router.post('/missed-call', handleMissedCall);
router.get('/missed-call', handleMissedCall);

/**
 * Get Recent Missed Call Leads
 * GET /api/whatsapp/missed-calls
 */
router.get('/missed-calls', async (req, res) => {
  try {
    const providedSecret =
      req.headers['x-missedcall-secret'] ||
      req.headers['x-webhook-secret'] ||
      req.query.secret;

    const validSecrets = [
      (process.env.MISSED_CALL_SECRET || '').trim(),
      (process.env.WHATSAPP_VERIFY_TOKEN || '').trim(),
      'trimurti_missed_call_2026',
      'trimurti_arena_secret_2026',
    ].filter(Boolean);

    const authHeader = req.headers['authorization'];

    // Require either secret token or admin bearer token
    if (!authHeader && (!providedSecret || !validSecrets.includes(providedSecret.trim()))) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const result = await pool.query(`
      SELECT id, phone, status, template_name, response, created_at 
      FROM missed_calls 
      ORDER BY created_at DESC 
      LIMIT 100
    `);

    res.json({ success: true, count: result.rows.length, missed_calls: result.rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * ADMIN: WhatsApp Template Analytics & Delivery Logs
 * GET /api/whatsapp/logs?search=&template_name=&status=&range=all|today|7d|30d&page=1&limit=25
 */
router.get('/logs', authMiddleware, async (req, res) => {
  try {
    const {
      search = '',
      template_name = '',
      status = '',
      range = 'all',
      page = '1',
      limit = '25',
    } = req.query;

    const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
    const limitNum = Math.min(100, Math.max(5, parseInt(String(limit), 10) || 25));
    const offset = (pageNum - 1) * limitNum;

    // 1. Global KPI summary
    const summaryRes = await pool.query(`
      SELECT
        COUNT(*)::int AS total_count,
        COUNT(*) FILTER (WHERE (created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date = (NOW() AT TIME ZONE 'Asia/Kolkata')::date)::int AS today_count,
        COUNT(*) FILTER (WHERE date_trunc('month', created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata') = date_trunc('month', NOW() AT TIME ZONE 'Asia/Kolkata'))::int AS month_count,
        COUNT(*) FILTER (WHERE status = 'sent')::int AS sent_count,
        COUNT(*) FILTER (WHERE status = 'delivered')::int AS delivered_count,
        COUNT(*) FILTER (WHERE status = 'read')::int AS read_count,
        COUNT(*) FILTER (WHERE status = 'failed')::int AS failed_count,
        COUNT(*) FILTER (WHERE status = 'pending')::int AS pending_count
      FROM whatsapp_logs
    `);

    // 2. Per-template breakdown
    const byTemplateRes = await pool.query(`
      SELECT
        template_name,
        MAX(purpose) AS purpose,
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE status IN ('sent', 'delivered', 'read'))::int AS success_count,
        COUNT(*) FILTER (WHERE status IN ('delivered', 'read'))::int AS delivered_or_read,
        COUNT(*) FILTER (WHERE status = 'failed')::int AS failed_count
      FROM whatsapp_logs
      GROUP BY template_name
      ORDER BY total DESC, template_name ASC
    `);

    const byTemplate = byTemplateRes.rows.map((row) => ({
      ...row,
      purpose: row.purpose || whatsappService.getTemplatePurpose(row.template_name),
    }));

    // 3. Build filtered logs query
    const conditions = [];
    const values = [];

    if (range === 'today') {
      conditions.push(`(wl.created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date = (NOW() AT TIME ZONE 'Asia/Kolkata')::date`);
    } else if (range === '7d') {
      conditions.push(`wl.created_at >= NOW() - INTERVAL '7 days'`);
    } else if (range === '30d') {
      conditions.push(`wl.created_at >= NOW() - INTERVAL '30 days'`);
    }

    if (template_name && template_name !== 'all') {
      values.push(String(template_name));
      conditions.push(`wl.template_name = $${values.length}`);
    }

    if (status && status !== 'all') {
      values.push(String(status));
      conditions.push(`wl.status = $${values.length}`);
    }

    if (search && String(search).trim()) {
      const term = `%${String(search).trim()}%`;
      values.push(term);
      const pIdx = values.length;
      conditions.push(`(
        wl.phone ILIKE $${pIdx}
        OR COALESCE(wl.recipient_name, '') ILIKE $${pIdx}
        OR COALESCE(u.name, '') ILIKE $${pIdx}
        OR wl.template_name ILIKE $${pIdx}
        OR COALESCE(wl.purpose, '') ILIKE $${pIdx}
      )`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const countQuery = `
      SELECT COUNT(*)::int AS total
      FROM whatsapp_logs wl
      LEFT JOIN LATERAL (
        SELECT name FROM users
        WHERE RIGHT(REGEXP_REPLACE(COALESCE(phone, ''), '[^0-9]', '', 'g'), 10) = RIGHT(REGEXP_REPLACE(wl.phone, '[^0-9]', '', 'g'), 10)
        LIMIT 1
      ) u ON true
      ${whereClause}
    `;
    const countRes = await pool.query(countQuery, values);
    const filteredTotal = countRes.rows[0]?.total || 0;

    values.push(limitNum, offset);
    const logsQuery = `
      SELECT
        wl.id,
        wl.phone,
        COALESCE(NULLIF(wl.recipient_name, ''), u.name, 'Player / Guest') AS recipient_name,
        wl.template_name,
        wl.purpose,
        wl.status,
        wl.wamid,
        wl.params,
        wl.error_message,
        wl.response,
        wl.created_at
      FROM whatsapp_logs wl
      LEFT JOIN LATERAL (
        SELECT name FROM users
        WHERE RIGHT(REGEXP_REPLACE(COALESCE(phone, ''), '[^0-9]', '', 'g'), 10) = RIGHT(REGEXP_REPLACE(wl.phone, '[^0-9]', '', 'g'), 10)
        LIMIT 1
      ) u ON true
      ${whereClause}
      ORDER BY wl.created_at DESC
      LIMIT $${values.length - 1} OFFSET $${values.length}
    `;
    const logsRes = await pool.query(logsQuery, values);

    const logs = logsRes.rows.map((row) => ({
      ...row,
      purpose: row.purpose || whatsappService.getTemplatePurpose(row.template_name),
      error_message:
        row.error_message ||
        row.response?.error?.error_data?.details ||
        row.response?.error?.message ||
        row.response?.message ||
        null,
    }));

    return res.json({
      summary: summaryRes.rows[0],
      by_template: byTemplate,
      logs,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total: filteredTotal,
        totalPages: Math.max(1, Math.ceil(filteredTotal / limitNum)),
      },
    });
  } catch (err) {
    console.error('[WHATSAPP LOGS ERROR]', err);
    return res.status(500).json({ error: 'Failed to load WhatsApp template logs' });
  }
});

module.exports = router;
