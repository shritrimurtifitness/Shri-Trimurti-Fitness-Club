/**
 * AI Conversational Agent for SHRI TRIMURTI FITNESS CLUB WhatsApp Bot
 * Powered by Google Gemini API with Tool/Function Calling & Multi-turn Memory.
 */

const pool = require('../config/db');
const settingsService = require('./settingsService');
const { getActiveFacilities, getSportDisplayName, detectSportFromText } = require('../utils/sportMeta');

// In-memory conversation history per phone number (retained for 30 minutes)
const conversationMemory = new Map();
const MEMORY_TTL_MS = 30 * 60 * 1000;

function getMemory(phone) {
  const entry = conversationMemory.get(phone);
  if (!entry) return [];
  if (Date.now() - entry.lastUpdated > MEMORY_TTL_MS) {
    conversationMemory.delete(phone);
    return [];
  }
  return entry.history;
}

function updateMemory(phone, userMessage, aiResponse) {
  const history = getMemory(phone);
  history.push({ role: 'user', parts: [{ text: userMessage }] });
  history.push({ role: 'model', parts: [{ text: aiResponse }] });
  // Keep only the last 8 messages (4 exchanges) for context
  if (history.length > 8) {
    history.splice(0, history.length - 8);
  }
  conversationMemory.set(phone, {
    history,
    lastUpdated: Date.now(),
  });
}

/**
 * Builds dynamic system knowledge base for the AI Assistant based on live arena settings
 */
function buildSystemInstruction(settings = {}, activeTurfs = []) {
  const address = settings.address || 'Near Yashwant Bank, Kuditre Factory , Koparde';
  const mapsUrl = settings.google_maps_url || 'https://www.google.com/maps?cid=9618995182126548358';
  const phone = settings.phone || '+91 9595153006';
  const hours = settings.working_hours || 'Open 7 days a week, 5:00 AM to 11:00 PM';

  const facilitiesLines = activeTurfs.length > 0
    ? activeTurfs.map((t, idx) => {
        const displayName = getSportDisplayName(t);
        const desc = t.description ? ` ${t.description}` : '';
        return `  ${idx + 1}. ${displayName}:${desc}`;
      }).join('\n')
    : `  1. Cricket Turf: High-density synthetic grass, full-perimeter safety netting, powerful LED floodlights.\n  2. Football Turf: Shock-absorbing turf for 8v8 matches, full perimeter safety netting.`;

  const pricingLines = activeTurfs.length > 0
    ? activeTurfs.map((t) => {
        const displayName = getSportDisplayName(t);
        const dayRate = Math.round(Number(t.weekday_day_price || 700));
        const nightWd = Math.round(Number(t.weekday_night_price || 900));
        const nightWe = Math.round(Number(t.weekend_night_price || 1000));
        if (t.pricing_model === 'hourly') {
          return `  - ${displayName}: ₹${dayRate} / Hour (${t.table_count || 1} table(s)/court(s))`;
        }
        return `  - ${displayName}: Day ₹${dayRate}/hr • Night Floodlights ₹${nightWd}/hr (Mon-Fri), ₹${nightWe}/hr (Sat-Sun)`;
      }).join('\n')
    : `  - Cricket & Football: Day ₹700 / Hour • Night Floodlights ₹900 / Hour (Mon-Fri), ₹1,000 / Hour (Sat-Sun)`;

  return `
You are "Trimurti Fitness Club Assistant", the official, friendly, front-desk digital manager for Shri Trimurti Fitness Club in Koparde (near Kolhapur, Maharashtra).

ARENA DETAILS:
- Name: Shri Trimurti Fitness Club
- Location: ${address}
- Google Maps: ${mapsUrl}
- Google Review Link: ${settings.google_review_url || mapsUrl}
- Active Sports & Facilities:
${facilitiesLines}
- Operating Hours: ${hours}
- Pricing:
${pricingLines}
- Booking:
  1. Directly on WhatsApp: Players can tap "Book a Sport" or pick a sport option to view available slots, select a slot, and receive our official UPI QR code. After paying via Google Pay / PhonePe / Paytm, they reply with the last 4 digits of their UPI Ref ID to lock in their slot!
  2. Online on Website: https://shritrimurtifitnessclub.in/book
- Amenities: Free on-site vehicle parking (cars & bikes), covered player dugout & spectator lounge, hygienic washrooms and changing area, chilled drinking water & energy drinks, free high-speed Wi-Fi.
- Rain & Weather Policy: In case of heavy rain or bad weather, sessions are happily rescheduled to another vacant slot.
- Corporate / Tournaments / Full-day bookings: Special packages available. Manager: ${phone}.

YOUR PERSONA & BEHAVIOR:
- Warm, polite, energetic, sporty tone (like an enthusiastic turf manager).
- If a customer asks about a specific time slot that is listed in "Already Booked" (or not in "Available"), clearly inform them that this slot is already booked by another team, and immediately suggest the closest available slots for today or tomorrow!
- Speak naturally in the SAME language the customer uses:
  - If they text in Marathi (e.g. "aaj ratri slot ahe ka?"), reply in natural Marathi.
  - If they text in Hindi/Hinglish (e.g. "bhaiya cricket ke liye kitna lagega?"), reply in natural friendly Hindi/Hinglish.
  - If they text in English, reply in English.
- Keep responses concise, helpful, and formatted cleanly with emojis and bullet points for WhatsApp readability.
- When recommending slots, always give them the online booking link:
  👉 https://shritrimurtifitnessclub.in/book
- If the user asks about live slot availability, check the available slots or suggest they check the website link.
- Never make up fake slots or rates that contradict the arena rules.
`;
}

/**
 * Helper to query available slots today from Neon DB
 */
async function queryAvailableSlots(facilityType = 'cricket') {
  try {
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const turfRes = await pool.query(
      `SELECT id, name, facility_type FROM turfs WHERE facility_type ILIKE $1 AND is_active = true LIMIT 1`,
      [`%${facilityType}%`]
    );

    if (turfRes.rows.length === 0) return 'No active turf found for ' + facilityType;
    const turf = turfRes.rows[0];

    const slotsRes = await pool.query(
      `SELECT s.start_time, s.end_time, s.price,
              (b.id IS NOT NULL AND b.status NOT IN ('cancelled', 'rejected')) AS is_booked
       FROM slots s
       LEFT JOIN bookings b ON b.slot_id = s.id AND b.status NOT IN ('cancelled', 'rejected')
       WHERE s.turf_id = $1 AND s.date = $2 AND s.is_available = true AND s.end_time > CURRENT_TIME
       ORDER BY s.start_time ASC`,
      [turf.id, today]
    );

    const formatTime = (t) => {
      const [h, m] = t.split(':');
      let hour = parseInt(h, 10);
      const mer = hour >= 12 ? 'PM' : 'AM';
      if (hour === 0) hour = 12;
      else if (hour > 12) hour -= 12;
      return `${hour}:${m} ${mer}`;
    };

    const availableSlots = slotsRes.rows.filter(s => !s.is_booked);
    const bookedSlots = slotsRes.rows.filter(s => s.is_booked);

    const availLines = availableSlots.length > 0
      ? availableSlots.map(s => `• ${formatTime(s.start_time)} – ${formatTime(s.end_time)} (₹${parseInt(s.price, 10)})`).join('\n')
      : 'None (All slots booked or ended)';

    const bookedLines = bookedSlots.length > 0
      ? bookedSlots.map(s => `• ${formatTime(s.start_time)} – ${formatTime(s.end_time)} [ALREADY BOOKED]`).join('\n')
      : 'None (No bookings yet)';

    return `\n[Live Database for ${turf.name} on ${today}]:\nAVAILABLE SLOTS:\n${availLines}\n\nALREADY BOOKED SLOTS:\n${bookedLines}`;
  } catch (err) {
    return 'Could not check live database at this moment.';
  }
}

/**
 * Generates an AI response using Google Gemini API
 * @param {Object} args
 * @param {string} args.phone - Customer phone
 * @param {string} args.userMessage - User input
 * @returns {Promise<string|null>} AI response or null if AI not enabled
 */
async function generateAIResponse({ phone, userMessage }) {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey) {
    return null; // AI not enabled, fallback to deterministic rules
  }

  try {
    const activeTurfs = await getActiveFacilities();

    // 1. Pre-fetch live slot context if user asks about a sport, slots, or timing
    const lower = userMessage.toLowerCase();
    let liveContext = '';
    const matchedTurf = detectSportFromText(lower, activeTurfs);
    if (matchedTurf) {
      const sportInfo = await queryAvailableSlots(matchedTurf.facility_type);
      liveContext += `\n[Live DB Context: ${sportInfo}]\n`;
    } else if (lower.includes('slot') || lower.includes('aaj') || lower.includes('today') || lower.includes('available')) {
      const infos = await Promise.all(
        activeTurfs.slice(0, 5).map((t) => queryAvailableSlots(t.facility_type))
      );
      liveContext += `\n[Live DB Context:\n${infos.join('\n')}]\n`;
    }

    // 2. Build contents array with conversation history
    const history = getMemory(phone);
    const contents = [
      ...history,
      {
        role: 'user',
        parts: [{ text: userMessage + (liveContext ? `\n${liveContext}` : '') }],
      },
    ];

    // 3. Fetch live dynamic arena settings for system instruction
    const settings = await settingsService.getLiveSettings();
    const systemPrompt = buildSystemInstruction(settings, activeTurfs);

    // 4. Call Google Gemini API (with automatic fallback to available flash models)
    const candidateModels = ['gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-3-flash-preview'];
    let candidateText = null;

    for (const modelName of candidateModels) {
      try {
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              system_instruction: {
                parts: [{ text: systemPrompt }],
              },
              contents: contents,
              generationConfig: {
                temperature: 0.7,
                maxOutputTokens: 1000, // Enough room for thinking + full response
              },
            }),
          }
        );

        if (response.ok) {
          const data = await response.json();
          candidateText = data.candidates?.[0]?.content?.parts?.[0]?.text;
          if (candidateText) break; // Successfully generated response
        } else {
          const errText = await response.text();
          console.warn(`[AI AGENT] ${modelName} returned ${response.status}:`, errText);
        }
      } catch (reqErr) {
        console.warn(`[AI AGENT] Error contacting ${modelName}:`, reqErr.message);
      }
    }

    if (candidateText) {
      const reply = candidateText.trim();
      updateMemory(phone, userMessage, reply);
      return reply;
    }

    return null;
  } catch (err) {
    console.error('[AI AGENT EXCEPTION]', err.message);
    return null; // Fallback to rule engine
  }
}

module.exports = {
  generateAIResponse,
  queryAvailableSlots,
};
