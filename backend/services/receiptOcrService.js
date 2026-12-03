/**
 * Receipt OCR Service for SHRI TRIMURTI FITNESS CLUB WhatsApp Bot
 * Powered by Google Gemini Flash Vision API (gemini-3.5-flash / gemini-3.5-flash-lite).
 *
 * Automatically detects and extracts:
 * - UPI Reference Number / UTR / Transaction ID (12+ digits)
 * - Last 4 digits of UPI Ref ID
 * - Payment Amount (₹)
 * - Payment App Name (Google Pay, PhonePe, Paytm, BHIM, CRED, etc.)
 * - Payment Status (Success, Completed, etc.)
 *
 * Privacy / Security:
 * - As requested by club admin, screenshots are NOT forwarded to anyone.
 * - Only the verified UTR/Ref digits are extracted in-memory to automate booking confirmation.
 */

let sharp = null;
try {
  sharp = require('sharp');
} catch (sharpErr) {
  console.warn('[RECEIPT OCR] sharp unavailable, compression disabled:', sharpErr.message);
}

const MAX_OCR_DIMENSION = 1200;
const COMPRESS_THRESHOLD_BYTES = 90 * 1024; // 90 KB

/**
 * Compresses and resizes a payment screenshot in memory for fast Gemini Vision OCR
 * while preserving sharp legibility of 12-digit UTR/UPI reference numbers.
 * @param {Buffer} buffer - Raw image buffer
 * @param {string} [mimeType='image/jpeg'] - Original MIME type
 * @returns {Promise<{ buffer: Buffer, base64Data: string, mimeType: string, compressed: boolean }>}
 */
async function compressReceiptForOcr(buffer, mimeType = 'image/jpeg') {
  if (!buffer || !Buffer.isBuffer(buffer) || buffer.length === 0) {
    return { buffer, base64Data: '', mimeType, compressed: false };
  }

  if (!sharp || buffer.length <= COMPRESS_THRESHOLD_BYTES) {
    return {
      buffer,
      base64Data: buffer.toString('base64'),
      mimeType: mimeType || 'image/jpeg',
      compressed: false,
    };
  }

  try {
    const compressedBuffer = await sharp(buffer)
      .rotate()
      .resize({
        width: MAX_OCR_DIMENSION,
        height: MAX_OCR_DIMENSION,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .jpeg({ quality: 78, mozjpeg: true })
      .toBuffer();

    const origKb = (buffer.length / 1024).toFixed(1);
    const compKb = (compressedBuffer.length / 1024).toFixed(1);
    console.log(`[RECEIPT OCR] Compressed screenshot ${origKb} KB -> ${compKb} KB`);

    return {
      buffer: compressedBuffer,
      base64Data: compressedBuffer.toString('base64'),
      mimeType: 'image/jpeg',
      compressed: true,
    };
  } catch (err) {
    console.warn('[RECEIPT OCR] Image compression failed, using original buffer:', err.message);
    return {
      buffer,
      base64Data: buffer.toString('base64'),
      mimeType: mimeType || 'image/jpeg',
      compressed: false,
    };
  }
}

/**
 * Downloads WhatsApp media binary from Meta Cloud API using mediaId.
 * @param {string} mediaId - WhatsApp media identifier from incoming webhook
 * @returns {Promise<{ buffer: Buffer, base64Data: string, mimeType: string }>}
 */
async function downloadMetaMedia(mediaId) {
  const token = process.env.WHATSAPP_TOKEN;
  if (!token) {
    throw new Error('WHATSAPP_TOKEN is not configured');
  }

  // Step 1: Query Graph API to get the media download URL
  const metaRes = await fetch(`https://graph.facebook.com/v21.0/${mediaId}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!metaRes.ok) {
    const errText = await metaRes.text();
    throw new Error(`Failed to fetch media metadata from Meta (Status ${metaRes.status}): ${errText}`);
  }

  const metaData = await metaRes.json();
  const downloadUrl = metaData.url;
  const mimeType = metaData.mime_type || 'image/jpeg';

  if (!downloadUrl) {
    throw new Error('Meta API returned no download URL for mediaId: ' + mediaId);
  }

  // Step 2: Download the binary file from Meta media CDN
  const fileRes = await fetch(downloadUrl, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!fileRes.ok) {
    const errText = await fileRes.text();
    throw new Error(`Failed to download media binary from Meta (Status ${fileRes.status}): ${errText}`);
  }

  const arrayBuffer = await fileRes.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const base64Data = buffer.toString('base64');

  return {
    buffer,
    base64Data,
    mimeType,
  };
}

/**
 * Analyzes payment receipt screenshot using Gemini Vision API to extract UPI details.
 * @param {Object} params
 * @param {string} [params.base64Data] - Base64 encoded image string
 * @param {Buffer} [params.buffer] - Image buffer
 * @param {string} [params.mimeType='image/jpeg'] - MIME type of the image
 * @returns {Promise<{ success: boolean, isPaymentReceipt: boolean, utr: string|null, last4: string|null, amount: number|null, app: string, status: string, error?: string }>}
 */
async function extractUpiRefFromReceipt({ base64Data, buffer, mimeType = 'image/jpeg' }) {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey) {
    console.warn('[RECEIPT OCR] GEMINI_API_KEY / GOOGLE_API_KEY is missing from environment');
    return {
      success: false,
      isPaymentReceipt: false,
      utr: null,
      last4: null,
      error: 'GEMINI_API_KEY not configured',
    };
  }

  const imageBase64 = base64Data || (buffer ? buffer.toString('base64') : null);
  if (!imageBase64) {
    return {
      success: false,
      isPaymentReceipt: false,
      utr: null,
      last4: null,
      error: 'No image data provided',
    };
  }

  const prompt = `You are an expert payment verification OCR AI for Indian UPI payment apps (Google Pay, PhonePe, Paytm, Slice, BHIM, Amazon Pay, CRED, Airtel Payments Bank, and Indian mobile banking apps).
Analyze this payment receipt or screenshot carefully.

Your task:
1. Determine if this image is a payment confirmation receipt, success screen, or payment history entry.
2. Locate the UPI Reference ID / UTR / RRN / UPI Transaction ID / Ref No / Google Transaction ID / Order ID:
   - In India, UPI Reference Numbers (UTR / RRN, e.g. "RRN: 632038208752" on Slice) are standard 12 numeric digits (e.g., 432187654321, 632038208752).
   - Some banking apps might show a 12-to-18 digit transaction reference.
   - Do NOT confuse masked bank account digits (like "xx0011") with the UTR / RRN.
3. Extract the last 4 digits of that UTR / RRN / UPI Reference ID.
4. Extract the payment amount (in ₹) paid.
5. Identify the payment app or provider.
6. Identify the payment status (e.g. Success, Paid, Completed, Pending, Failed).

Return ONLY a raw JSON object with NO markdown formatting, NO backticks (\`\`\`), and NO explanation:
{
  "isPaymentReceipt": true,
  "utr": "271227122715",
  "last4": "2715",
  "amount": 700,
  "app": "Google Pay",
  "status": "Success"
}

If this image is NOT a payment receipt, or if no UPI/transaction reference is identifiable, return:
{
  "isPaymentReceipt": false,
  "utr": null,
  "last4": null,
  "amount": null,
  "app": "Unknown",
  "status": "Unknown"
}`;

  const candidateModels = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-3-flash-preview'];
  let lastError = null;

  for (const modelName of candidateModels) {
    try {
      const buildBody = (useJsonMime) => JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              {
                inline_data: {
                  mime_type: mimeType || 'image/jpeg',
                  data: imageBase64,
                },
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          maxOutputTokens: 600,
          ...(useJsonMime ? { responseMimeType: 'application/json' } : {}),
        },
      });

      const callGemini = (useJsonMime) => fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: buildBody(useJsonMime),
        }
      );

      let response = await callGemini(true);
      if (response.status === 400) {
        response = await callGemini(false);
      }

      if (!response.ok) {
        const errText = await response.text();
        console.warn(`[RECEIPT OCR] ${modelName} returned status ${response.status}:`, errText);
        lastError = `Status ${response.status}: ${errText}`;
        continue;
      }

      const data = await response.json();
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();

      if (!rawText) {
        console.warn(`[RECEIPT OCR] Empty response from ${modelName}`);
        continue;
      }

      // Clean JSON string (remove possible markdown ```json ... ``` blocks)
      const cleanJson = rawText
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/```$/i, '')
        .trim();

      let parsed;
      try {
        parsed = JSON.parse(cleanJson);
      } catch (jsonErr) {
        // Fallback: search for JSON object inside response
        const match = cleanJson.match(/\{[\s\S]*\}/);
        if (match) {
          parsed = JSON.parse(match[0]);
        } else {
          throw jsonErr;
        }
      }

      // Normalize UTR and always derive last4 from UTR when UTR has 8+ digits
      let utr = parsed.utr ? String(parsed.utr).trim() : null;
      let last4 = parsed.last4 ? String(parsed.last4).trim() : null;
      const utrDigits = utr ? utr.replace(/\D/g, '') : '';

      if (utrDigits.length >= 8) {
        last4 = utrDigits.slice(-4);
      } else if (!last4 && utrDigits.length >= 4) {
        last4 = utrDigits.slice(-4);
      } else if (last4) {
        const digitsOnly = last4.replace(/\D/g, '');
        if (digitsOnly.length >= 4) {
          last4 = digitsOnly.slice(-4);
        }
      }

      return {
        success: true,
        isPaymentReceipt: Boolean(parsed.isPaymentReceipt),
        utr: utr || null,
        last4: last4 || null,
        amount: typeof parsed.amount === 'number' ? parsed.amount : (parsed.amount ? parseFloat(parsed.amount) : null),
        app: parsed.app || 'Unknown',
        status: parsed.status || 'Success',
        raw: parsed,
      };
    } catch (err) {
      console.warn(`[RECEIPT OCR] Error with model ${modelName}:`, err.message);
      lastError = err.message;
    }
  }

  return {
    success: false,
    isPaymentReceipt: false,
    utr: null,
    last4: null,
    error: lastError || 'All Vision OCR models failed',
  };
}

/**
 * Downloads image from Meta Cloud API and runs OCR analysis.
 * @param {Object} params
 * @param {string} [params.mediaId] - Meta WhatsApp media ID
 * @param {string} [params.mimeType] - MIME type
 * @param {string} [params.base64Data] - Direct base64 data (if already downloaded)
 * @param {Buffer} [params.buffer] - Direct binary buffer (if already downloaded)
 * @returns {Promise<{ success: boolean, isPaymentReceipt: boolean, utr: string|null, last4: string|null, amount: number|null, app: string, status: string, error?: string }>}
 */
async function processReceiptImage({ mediaId, mimeType, base64Data, buffer }) {
  try {
    let resolvedBase64 = base64Data;
    let resolvedMime = mimeType || 'image/jpeg';
    let resolvedBuffer = buffer;

    if (mediaId && !resolvedBase64 && !resolvedBuffer) {
      console.log(`[RECEIPT OCR] Downloading mediaId ${mediaId} from Meta WhatsApp Cloud API...`);
      const downloaded = await downloadMetaMedia(mediaId);
      resolvedBase64 = downloaded.base64Data;
      resolvedMime = downloaded.mimeType || resolvedMime;
      resolvedBuffer = downloaded.buffer;
    }

    // Compress high-res screenshot in memory before sending to Vision OCR
    const rawBuffer = resolvedBuffer || (resolvedBase64 ? Buffer.from(resolvedBase64, 'base64') : null);
    if (rawBuffer) {
      const optimized = await compressReceiptForOcr(rawBuffer, resolvedMime);
      resolvedBuffer = optimized.buffer;
      resolvedBase64 = optimized.base64Data;
      resolvedMime = optimized.mimeType;
    }

    const result = await extractUpiRefFromReceipt({
      base64Data: resolvedBase64,
      buffer: resolvedBuffer,
      mimeType: resolvedMime,
    });

    console.log('[RECEIPT OCR RESULT]', {
      success: result.success,
      isPaymentReceipt: result.isPaymentReceipt,
      utr: result.utr,
      last4: result.last4,
      amount: result.amount,
      app: result.app,
    });

    return result;
  } catch (err) {
    console.error('[RECEIPT OCR PROCESS EXCEPTION]', err.message);
    return {
      success: false,
      isPaymentReceipt: false,
      utr: null,
      last4: null,
      error: err.message,
    };
  }
}

module.exports = {
  compressReceiptForOcr,
  downloadMetaMedia,
  extractUpiRefFromReceipt,
  processReceiptImage,
};
