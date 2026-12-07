const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const pool = require('../config/db');
const { loginLimiter } = require('../middleware/rateLimiter');
const { Resend } = require('resend');
const crypto = require('crypto');
const cache = require('../config/cache');
const {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} = require('@simplewebauthn/server');

const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;

const authMiddleware = require('../middleware/auth');

// Helper for audit logging
async function logAction(adminId, action, details) {
  try {
    await pool.query('INSERT INTO audit_logs (admin_id, action, details) VALUES ($1, $2, $3)', [adminId, action, details]);
  } catch (err) {
    console.error('Audit log failed:', err);
  }
}

// GET /profiles - Public list of staff for PIN login selection
router.get('/staff-profiles', async (req, res) => {
  try {
    const result = await pool.query('SELECT id, name FROM users WHERE role = $1 ORDER BY name ASC', ['staff']);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /me - Validate current session & return user profile (triggers sliding token refresh)
router.get('/me', authMiddleware, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT id, name, email, role, allowed_tabs FROM users WHERE id = $1',
      [req.user.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }
    res.json({ user: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

router.post('/login', loginLimiter, async (req, res) => {
  try {
    const { email, password, rememberMe } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'Email and password required' });

    const result = await pool.query('SELECT * FROM users WHERE email = $1 AND role IN ($2, $3)', [email, 'admin', 'staff']);
    const user = result.rows[0];
    if (!user) return res.status(401).json({ error: 'Invalid credentials' });

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) return res.status(401).json({ error: 'Invalid credentials' });

    const expiresIn = rememberMe ? '30d' : '24h';
    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role, allowed_tabs: user.allowed_tabs || [], token_version: user.token_version }, 
      process.env.JWT_SECRET, 
      { expiresIn }
    );
    res.json({ 
      token, 
      expiresIn,
      user: { id: user.id, name: user.name, email: user.email, role: user.role, allowed_tabs: user.allowed_tabs || [] } 
    });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

router.post('/login-pin', loginLimiter, async (req, res) => {
  try {
    const { email, pin, rememberMe } = req.body;
    if (!email || !pin) return res.status(400).json({ error: 'Email and PIN required' });

    const result = await pool.query('SELECT * FROM users WHERE email = $1 AND role IN ($2, $3)', [email, 'admin', 'staff']);
    const user = result.rows[0];
    if (!user || !user.pin_hash) return res.status(401).json({ error: 'PIN login not set up or invalid credentials' });

    const valid = await bcrypt.compare(pin, user.pin_hash);
    if (!valid) return res.status(401).json({ error: 'Invalid PIN' });

    const expiresIn = rememberMe ? '30d' : '24h';
    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role, allowed_tabs: user.allowed_tabs || [], token_version: user.token_version }, 
      process.env.JWT_SECRET, 
      { expiresIn }
    );
    res.json({ 
      token, 
      expiresIn,
      user: { id: user.id, name: user.name, email: user.email, role: user.role, allowed_tabs: user.allowed_tabs || [] } 
    });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// Update Profile
router.put('/profile', authMiddleware, async (req, res) => {
  try {
    const { name, email } = req.body;
    if (!name) return res.status(400).json({ error: 'Name is required' });

    await pool.query(
      'UPDATE users SET name = $1, email = $2 WHERE id = $3',
      [name, email || req.user.email, req.user.id]
    );

    await logAction(req.user.id, 'UPDATE_PROFILE', `Updated name to ${name}`);
    res.json({ message: 'Profile updated successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// Update Password
router.put('/password', authMiddleware, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) return res.status(400).json({ error: 'Both passwords required' });

    const result = await pool.query('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
    const user = result.rows[0];

    const valid = await bcrypt.compare(currentPassword, user.password_hash);
    if (!valid) return res.status(401).json({ error: 'Current password incorrect' });

    const newHash = await bcrypt.hash(newPassword, 10);
    await pool.query('UPDATE users SET password_hash = $1 WHERE id = $2', [newHash, req.user.id]);

    await logAction(req.user.id, 'CHANGE_PASSWORD', 'Password updated successfully');
    res.json({ message: 'Password updated successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// Logout from all devices
router.post('/logout-all', authMiddleware, async (req, res) => {
  try {
    await pool.query('UPDATE users SET token_version = token_version + 1 WHERE id = $1', [req.user.id]);
    await logAction(req.user.id, 'GLOBAL_LOGOUT', 'User logged out from all devices');
    res.json({ message: 'Logged out from all devices successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// Update PIN
router.put('/pin', authMiddleware, async (req, res) => {
  try {
    const { currentPassword, newPin } = req.body;
    if (!currentPassword || !newPin) return res.status(400).json({ error: 'Both password and new PIN required' });
    if (!/^\d{4}$/.test(newPin)) return res.status(400).json({ error: 'PIN must be exactly 4 digits' });

    const result = await pool.query('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
    const user = result.rows[0];

    const valid = await bcrypt.compare(currentPassword, user.password_hash);
    if (!valid) return res.status(401).json({ error: 'Current password incorrect' });

    const pinHash = await bcrypt.hash(newPin, 10);
    await pool.query('UPDATE users SET pin_hash = $1 WHERE id = $2', [pinHash, req.user.id]);

    await logAction(req.user.id, 'CHANGE_PIN', '4-digit PIN updated successfully');
    res.json({ message: 'PIN updated successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// Staff Login via PIN (Selection flow)
router.post('/login-staff-pin', loginLimiter, async (req, res) => {
  try {
    const { id, pin, rememberMe = true } = req.body;
    if (!id || !pin) return res.status(400).json({ error: 'Staff ID and PIN required' });

    const result = await pool.query('SELECT * FROM users WHERE id = $1 AND role = $2', [id, 'staff']);
    const user = result.rows[0];
    if (!user || !user.pin_hash) return res.status(401).json({ error: 'Invalid staff member or PIN not set' });

    const valid = await bcrypt.compare(pin, user.pin_hash);
    if (!valid) return res.status(401).json({ error: 'Invalid PIN' });

    const expiresIn = rememberMe ? '30d' : '24h';
    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role, allowed_tabs: user.allowed_tabs || [], token_version: user.token_version }, 
      process.env.JWT_SECRET, 
      { expiresIn }
    );
    res.json({ 
      token, 
      expiresIn,
      user: { id: user.id, name: user.name, email: user.email, role: user.role, allowed_tabs: user.allowed_tabs || [] } 
    });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// Forgot Password - Initiate Reset
router.post('/forgot-password', loginLimiter, async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ error: 'Email is required' });

    // Verify user exists and is admin/staff
    const result = await pool.query('SELECT id, name FROM users WHERE email = $1 AND role IN ($2, $3)', [email, 'admin', 'staff']);
    const user = result.rows[0];

    // Security: Even if user doesn't exist, we return success to prevent email enumeration
    if (!user) {
      return res.json({ message: 'If this email exists, a reset link has been sent.' });
    }

    // Generate Token
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 3600000); // 1 hour

    // Save to DB
    await pool.query('INSERT INTO password_resets (user_id, token, expires_at) VALUES ($1, $2, $3)', [user.id, token, expiresAt]);

    // Send Email
    if (resend) {
      const resetLink = `${process.env.FRONTEND_URL || 'http://localhost:5173'}/reset-password?token=${token}`;
      
      await resend.emails.send({
        from: 'SHRI TRIMURTI FITNESS CLUB <onboarding@resend.dev>',
        to: email,
        subject: 'Reset Your Admin Password',
        html: `
          <div style="font-family: sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #eee; border-radius: 10px;">
            <h2 style="color: #4CAF50; text-align: center;">Password Reset Request</h2>
            <p>Hi ${user.name},</p>
            <p>We received a request to reset your admin password for <strong>SHRI TRIMURTI FITNESS CLUB</strong>.</p>
            <p>Click the button below to set a new password. This link is valid for 1 hour.</p>
            <div style="text-align: center; margin: 30px 0;">
              <a href="${resetLink}" style="background-color: #4CAF50; color: white; padding: 12px 25px; text-decoration: none; border-radius: 5px; font-weight: bold;">Reset Password</a>
            </div>
            <p style="color: #666; font-size: 12px;">If you didn't request this, please ignore this email or contact the main administrator.</p>
            <hr style="border: none; border-top: 1px solid #eee;" />
            <p style="color: #999; font-size: 10px; text-align: center;">&copy; 2026 SHRI TRIMURTI FITNESS CLUB</p>
          </div>
        `
      });
    } else {
      console.warn('[AUTH] Resend API Key missing. Reset link:', `${process.env.FRONTEND_URL}/reset-password?token=${token}`);
    }

    await logAction(user.id, 'FORGOT_PASSWORD_REQUEST', `Reset link sent to ${email}`);
    res.json({ message: 'If this email exists, a reset link has been sent.' });
  } catch (err) {
    console.error('Forgot password error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Reset Password - Finalize via Token
router.post('/reset-password', loginLimiter, async (req, res) => {
  try {
    const { token, newPassword } = req.body;
    if (!token || !newPassword) return res.status(400).json({ error: 'Token and new password required' });

    // Validate token
    const result = await pool.query(
      'SELECT r.* FROM password_resets r WHERE r.token = $1 AND r.expires_at > NOW()',
      [token]
    );
    const resetRequest = result.rows[0];

    if (!resetRequest) {
      return res.status(400).json({ error: 'Invalid or expired reset token' });
    }

    // Update Password
    const newHash = await bcrypt.hash(newPassword, 10);
    await pool.query('UPDATE users SET password_hash = $1 WHERE id = $2', [newHash, resetRequest.user_id]);

    // Update token version to logout from everywhere else
    await pool.query('UPDATE users SET token_version = token_version + 1 WHERE id = $1', [resetRequest.user_id]);

    // Clean up used token
    await pool.query('DELETE FROM password_resets WHERE token = $1', [token]);

    await logAction(resetRequest.user_id, 'PASSWORD_RESET_SUCCESS', 'User successfully reset password via email token');
    res.json({ message: 'Password reset successful. You can now login with your new password.' });
  } catch (err) {
    console.error('Reset password error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// ============================================================================
// WEBAUTHN / BIOMETRIC PASSKEY AUTHENTICATION (Fingerprint / Face Unlock)
// ============================================================================
const webauthnChallengeFallback = new Map();

function getWebAuthnConfig(req) {
  const originHeader = req.headers.origin || '';
  const hostHeader = req.headers.host || 'localhost';
  let rpID = (process.env.WEBAUTHN_RP_ID || '').trim();
  let expectedOrigin = (process.env.WEBAUTHN_ORIGIN || '').trim();

  if (!expectedOrigin) {
    if (originHeader) {
      expectedOrigin = originHeader;
    } else {
      const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
      expectedOrigin = `${proto}://${hostHeader}`;
    }
  }

  if (!rpID) {
    try {
      rpID = new URL(expectedOrigin).hostname;
    } catch {
      rpID = hostHeader.split(':')[0];
    }
  }

  // Allow both www and apex domain if shritrimurtifitnessclub.in
  const allowedOrigins = Array.from(new Set([
    expectedOrigin,
    'https://shritrimurtifitnessclub.in',
    'https://www.shritrimurtifitnessclub.in',
    process.env.FRONTEND_URL,
  ].filter(Boolean)));

  return {
    rpName: 'Shri Trimurti Fitness Club',
    rpID,
    expectedOrigin: allowedOrigins,
  };
}

function parseDeviceName(ua = '') {
  if (/SamsungBrowser|SM-/i.test(ua)) return 'Samsung Android PWA';
  if (/Android/i.test(ua)) return 'Android Device';
  if (/iPhone|iPad/i.test(ua)) return 'Apple iOS Device';
  if (/Mac OS X/i.test(ua)) return 'Mac / Touch ID';
  if (/Windows/i.test(ua)) return 'Windows Hello';
  if (/Linux/i.test(ua)) return 'Linux Browser';
  return 'Registered Device';
}

async function storeChallenge(key, data) {
  const payload = JSON.stringify(data);
  try {
    await cache.set(key, payload, 300);
  } catch {}
  webauthnChallengeFallback.set(key, { data, expiresAt: Date.now() + 300000 });
}

async function consumeChallenge(key) {
  let raw = null;
  try {
    raw = await cache.get(key);
    if (raw) await cache.del(key);
  } catch {}
  if (raw) {
    return typeof raw === 'string' ? JSON.parse(raw) : raw;
  }
  const entry = webauthnChallengeFallback.get(key);
  webauthnChallengeFallback.delete(key);
  if (entry && entry.expiresAt > Date.now()) {
    return entry.data;
  }
  return null;
}

// 1. Begin biometric passkey registration (logged-in Admin/Staff)
router.post('/webauthn/register-options', authMiddleware, async (req, res) => {
  try {
    const userRes = await pool.query('SELECT id, name, email FROM users WHERE id = $1', [req.user.id]);
    if (userRes.rows.length === 0) return res.status(404).json({ error: 'User not found' });
    const user = userRes.rows[0];

    const existingRes = await pool.query(
      'SELECT credential_id, transports FROM user_passkeys WHERE user_id = $1',
      [user.id]
    );

    const { rpName, rpID } = getWebAuthnConfig(req);
    const options = await generateRegistrationOptions({
      rpName,
      rpID,
      userID: Buffer.from(String(user.id), 'utf8'),
      userName: user.email || user.name || String(user.id),
      userDisplayName: user.name || user.email || 'Admin',
      attestationType: 'none',
      excludeCredentials: existingRes.rows.map((row) => ({
        id: row.credential_id,
        transports: row.transports || undefined,
      })),
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        userVerification: 'required',
        residentKey: 'preferred',
      },
    });

    await storeChallenge(`webauthn:reg:${user.id}`, { challenge: options.challenge });
    return res.json(options);
  } catch (err) {
    console.error('[WEBAUTHN REGISTER OPTIONS ERROR]', err);
    return res.status(500).json({ error: 'Failed to start biometric registration' });
  }
});

// 2. Verify and store biometric passkey
router.post('/webauthn/register-verify', authMiddleware, async (req, res) => {
  try {
    const { response: regResponse, deviceName } = req.body || {};
    if (!regResponse) return res.status(400).json({ error: 'Missing WebAuthn registration response' });

    const stored = await consumeChallenge(`webauthn:reg:${req.user.id}`);
    if (!stored?.challenge) {
      return res.status(400).json({ error: 'Biometric registration session expired. Please try again.' });
    }

    const { rpID, expectedOrigin } = getWebAuthnConfig(req);
    const verification = await verifyRegistrationResponse({
      response: regResponse,
      expectedChallenge: stored.challenge,
      expectedOrigin,
      expectedRPID: rpID,
      requireUserVerification: true,
    });

    if (!verification.verified || !verification.registrationInfo) {
      return res.status(400).json({ error: 'Biometric verification failed' });
    }

    const { credential } = verification.registrationInfo;
    const publicKeyB64 = Buffer.from(credential.publicKey).toString('base64url');
    const friendlyName = (deviceName && String(deviceName).trim()) || parseDeviceName(req.headers['user-agent']);

    const saved = await pool.query(
      `INSERT INTO user_passkeys (user_id, credential_id, public_key, counter, transports, device_name)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (credential_id) DO UPDATE
         SET public_key = EXCLUDED.public_key,
             counter = EXCLUDED.counter,
             device_name = EXCLUDED.device_name
       RETURNING id, device_name, created_at, last_used_at`,
      [
        req.user.id,
        credential.id,
        publicKeyB64,
        credential.counter || 0,
        credential.transports || ['internal'],
        friendlyName,
      ]
    );

    await logAction(req.user.id, 'WEBAUTHN_ENROLLED', `Registered biometric passkey on ${friendlyName}`);
    return res.json({ verified: true, passkey: saved.rows[0] });
  } catch (err) {
    console.error('[WEBAUTHN REGISTER VERIFY ERROR]', err);
    return res.status(400).json({ error: err.message || 'Biometric registration failed' });
  }
});

// 3. List current user's enrolled biometric devices
router.get('/webauthn/credentials', authMiddleware, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT id, device_name, created_at, last_used_at FROM user_passkeys WHERE user_id = $1 ORDER BY created_at DESC',
      [req.user.id]
    );
    return res.json({ credentials: result.rows });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to fetch biometric devices' });
  }
});

// 4. Revoke an enrolled biometric device
router.delete('/webauthn/credentials/:id', authMiddleware, async (req, res) => {
  try {
    const delRes = await pool.query(
      'DELETE FROM user_passkeys WHERE id = $1 AND user_id = $2 RETURNING device_name',
      [req.params.id, req.user.id]
    );
    if (delRes.rows.length === 0) {
      return res.status(404).json({ error: 'Device passkey not found' });
    }
    await logAction(req.user.id, 'WEBAUTHN_REVOKED', `Removed biometric passkey (${delRes.rows[0].device_name})`);
    return res.json({ success: true });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to remove biometric device' });
  }
});

// 5. Begin biometric login
router.post('/webauthn/login-options', loginLimiter, async (req, res) => {
  try {
    const { email } = req.body || {};
    let allowCredentials = [];
    let userId = null;

    if (email && String(email).trim()) {
      const uRes = await pool.query(
        'SELECT id FROM users WHERE LOWER(email) = LOWER($1) AND role IN ($2, $3)',
        [String(email).trim(), 'admin', 'staff']
      );
      if (uRes.rows.length > 0) {
        userId = uRes.rows[0].id;
        const credsRes = await pool.query(
          'SELECT credential_id, transports FROM user_passkeys WHERE user_id = $1',
          [userId]
        );
        allowCredentials = credsRes.rows.map((row) => ({
          id: row.credential_id,
          transports: row.transports || undefined,
        }));
      }
    }

    if (email && allowCredentials.length === 0) {
      return res.status(400).json({
        error: 'No fingerprint/biometric passkey registered for this account yet. Log in once with Password/PIN and enable it in Settings → Account.',
      });
    }

    const { rpID } = getWebAuthnConfig(req);
    const options = await generateAuthenticationOptions({
      rpID,
      userVerification: 'required',
      ...(allowCredentials.length > 0 ? { allowCredentials } : {}),
    });

    const challengeToken = crypto.randomUUID();
    await storeChallenge(`webauthn:login:${challengeToken}`, {
      challenge: options.challenge,
      userId,
    });

    return res.json({ options, challengeToken });
  } catch (err) {
    console.error('[WEBAUTHN LOGIN OPTIONS ERROR]', err);
    return res.status(500).json({ error: 'Failed to initialize biometric login' });
  }
});

// 6. Verify biometric assertion & issue JWT token
router.post('/webauthn/login-verify', loginLimiter, async (req, res) => {
  try {
    const { response: authResponse, challengeToken, rememberMe = true } = req.body || {};
    if (!authResponse || !challengeToken) {
      return res.status(400).json({ error: 'Missing biometric verification payload' });
    }

    const stored = await consumeChallenge(`webauthn:login:${challengeToken}`);
    if (!stored?.challenge) {
      return res.status(400).json({ error: 'Biometric login timed out. Please tap again.' });
    }

    const credId = authResponse.id;
    const pkRes = await pool.query(
      `SELECT pk.*, u.id as uid, u.name, u.email, u.role, u.allowed_tabs, u.token_version
       FROM user_passkeys pk
       JOIN users u ON u.id = pk.user_id
       WHERE pk.credential_id = $1 AND u.role IN ('admin', 'staff')`,
      [credId]
    );

    if (pkRes.rows.length === 0) {
      return res.status(401).json({ error: 'Unrecognized biometric credential. Please log in with Password or PIN.' });
    }

    const row = pkRes.rows[0];
    if (stored.userId && row.uid !== stored.userId) {
      return res.status(401).json({ error: 'Credential does not match selected account' });
    }

    const { rpID, expectedOrigin } = getWebAuthnConfig(req);
    const verification = await verifyAuthenticationResponse({
      response: authResponse,
      expectedChallenge: stored.challenge,
      expectedOrigin,
      expectedRPID: rpID,
      requireUserVerification: true,
      credential: {
        id: row.credential_id,
        publicKey: Uint8Array.from(Buffer.from(row.public_key, 'base64url')),
        counter: Number(row.counter) || 0,
        transports: row.transports || undefined,
      },
    });

    if (!verification.verified) {
      return res.status(401).json({ error: 'Biometric verification failed' });
    }

    const newCounter = verification.authenticationInfo?.newCounter ?? Number(row.counter || 0);
    await pool.query(
      'UPDATE user_passkeys SET counter = $1, last_used_at = NOW() WHERE id = $2',
      [newCounter, row.id]
    );

    const expiresIn = rememberMe ? '30d' : '24h';
    const token = jwt.sign(
      {
        id: row.uid,
        email: row.email,
        role: row.role,
        allowed_tabs: row.allowed_tabs || [],
        token_version: row.token_version,
      },
      process.env.JWT_SECRET,
      { expiresIn }
    );

    await logAction(row.uid, 'WEBAUTHN_LOGIN', `Logged in via biometrics (${row.device_name || 'Device'})`);

    return res.json({
      token,
      expiresIn,
      user: {
        id: row.uid,
        name: row.name,
        email: row.email,
        role: row.role,
        allowed_tabs: row.allowed_tabs || [],
      },
    });
  } catch (err) {
    console.error('[WEBAUTHN LOGIN VERIFY ERROR]', err);
    return res.status(401).json({ error: err.message || 'Biometric login failed' });
  }
});

module.exports = router;
