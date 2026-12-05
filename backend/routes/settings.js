const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const authMiddleware = require('../middleware/auth');
const cache = require('../config/cache');
const cloudinary = require('../config/cloudinary');
const multer = require('multer');
const { CloudinaryStorage } = require('multer-storage-cloudinary');

const qrStorage = new CloudinaryStorage({
  cloudinary: cloudinary,
  params: {
    folder: 'shri-trimurti-fitness-club/upi-qr',
    allowed_formats: ['jpg', 'png', 'webp', 'jpeg'],
  },
});
const qrUpload = multer({
  storage: qrStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
});

// Helper for audit logging
async function logAction(adminId, action, details) {
  try {
    await pool.query('INSERT INTO audit_logs (admin_id, action, details) VALUES ($1, $2, $3)', [adminId, action, details]);
  } catch (err) {
    console.error('Audit log failed:', err);
  }
}

// Get public site settings (contact info)
router.get('/contact', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM site_settings WHERE id = 1');
    if (result.rows.length === 0) {
      return res.json({ 
        address: '', phone: '', email: '', working_hours: '', 
        facebook_url: '', instagram_url: '', twitter_url: '',
        map_embed_url: 'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3821.6516423908665!2d74.120735!3d16.6943068!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3bc1adfbed242d0d%3A0x78d9a54fdca8460e!2sShri%20Trimurti%20Fitness%20Club!5e0!3m2!1sen!2sin!4v1794397156504!5m2!1sen!2sin',
        gateway_percent: 2.00, gst_percent: 18.00,
        google_rating: 4.6, google_reviews_count: 150, google_maps_url: 'https://www.google.com/maps?cid=9618995182126548358',
        google_review_url: 'https://g.page/r/CYbF2I4niX2FEBM/review',
        google_place_id: 'ChIJka6HtZytwTsRhsXYjieJfYU',
        show_testimonials: false,
        show_location_map: true,
        multi_hour_discount_per_hour: 100,
        upi_id: 'harshvardhanp@slc',
        upi_qr_url: 'https://res.cloudinary.com/dvie6djfw/image/upload/v1794394762/shri-trimurti-fitness-club/upi-qr/active_upi_qr.png'
      });
    }
    res.json(result.rows[0]);
  } catch (err) {
    console.error('Error fetching contact settings:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Admin: Toggle testimonials visibility on landing page
router.patch('/toggle-testimonials', authMiddleware, async (req, res) => {
  try {
    const body = req.body || {};
    const hasExplicit = typeof body.show_testimonials === 'boolean';

    const query = hasExplicit
      ? 'UPDATE site_settings SET show_testimonials = $1, updated_at = NOW() WHERE id = 1 RETURNING *'
      : 'UPDATE site_settings SET show_testimonials = NOT COALESCE(show_testimonials, true), updated_at = NOW() WHERE id = 1 RETURNING *';

    const params = hasExplicit ? [body.show_testimonials] : [];
    const result = await pool.query(query, params);

    await cache.del('site:settings');
    await logAction(req.user.id, 'TOGGLE_TESTIMONIALS_VISIBILITY', `Set show_testimonials to ${result.rows[0]?.show_testimonials}`);

    req.app.get('io').emit('settings_updated');

    res.json(result.rows[0]);
  } catch (err) {
    console.error('Error toggling testimonials visibility:', err);
    res.status(500).json({ error: 'Server error: ' + err.message });
  }
});

// Admin: Toggle location map visibility on landing page
router.patch('/toggle-location-map', authMiddleware, async (req, res) => {
  try {
    const body = req.body || {};
    const hasExplicit = typeof body.show_location_map === 'boolean';

    const query = hasExplicit
      ? 'UPDATE site_settings SET show_location_map = $1, updated_at = NOW() WHERE id = 1 RETURNING *'
      : 'UPDATE site_settings SET show_location_map = NOT COALESCE(show_location_map, true), updated_at = NOW() WHERE id = 1 RETURNING *';

    const params = hasExplicit ? [body.show_location_map] : [];
    const result = await pool.query(query, params);

    await cache.del('site:settings');
    await logAction(req.user.id, 'TOGGLE_LOCATION_MAP_VISIBILITY', `Set show_location_map to ${result.rows[0]?.show_location_map}`);

    req.app.get('io').emit('settings_updated');

    res.json(result.rows[0]);
  } catch (err) {
    console.error('Error toggling location map visibility:', err);
    res.status(500).json({ error: 'Server error: ' + err.message });
  }
});

// Update site settings (Admin only)
router.put('/contact', authMiddleware, async (req, res) => {
  const { 
    address, phone, email, working_hours, 
    facebook_url, instagram_url, twitter_url, map_embed_url,
    gateway_percent, gst_percent,
    google_rating, google_reviews_count, google_maps_url,
    google_review_url, google_place_id,
    show_testimonials,
    show_location_map,
    upi_id, upi_qr_url,
    multi_hour_discount_per_hour
  } = req.body;

  const parsedMultiHourDiscount =
    multi_hour_discount_per_hour !== undefined && multi_hour_discount_per_hour !== null && multi_hour_discount_per_hour !== ''
      ? Math.max(0, Math.round(Number(multi_hour_discount_per_hour) || 0))
      : null;

  try {
    const query = `
      UPDATE site_settings 
      SET address = COALESCE($1, address), 
          phone = COALESCE($2, phone), 
          email = COALESCE($3, email), 
          working_hours = COALESCE($4, working_hours), 
          facebook_url = COALESCE($5, facebook_url), 
          instagram_url = COALESCE($6, instagram_url), 
          twitter_url = COALESCE($7, twitter_url),
          map_embed_url = COALESCE($8, map_embed_url),
          gateway_percent = COALESCE($9, gateway_percent),
          gst_percent = COALESCE($10, gst_percent),
          google_rating = COALESCE($11, google_rating),
          google_reviews_count = COALESCE($12, google_reviews_count),
          google_maps_url = COALESCE($13, google_maps_url),
          show_testimonials = COALESCE($14, show_testimonials),
          upi_id = COALESCE($15, upi_id),
          upi_qr_url = COALESCE($16, upi_qr_url),
          show_location_map = COALESCE($17, show_location_map),
          google_review_url = COALESCE($18, google_review_url),
          google_place_id = COALESCE($19, google_place_id),
          multi_hour_discount_per_hour = COALESCE($20, multi_hour_discount_per_hour),
          updated_at = NOW()
      WHERE id = 1
      RETURNING *
    `;
    const result = await pool.query(query, [
      address, phone, email, working_hours, 
      facebook_url, instagram_url, twitter_url, map_embed_url,
      gateway_percent, gst_percent,
      google_rating, google_reviews_count, google_maps_url,
      typeof show_testimonials === 'boolean' ? show_testimonials : null,
      upi_id, upi_qr_url,
      typeof show_location_map === 'boolean' ? show_location_map : null,
      google_review_url,
      google_place_id,
      parsedMultiHourDiscount
    ]);
    
    await cache.del('site:settings'); // Invalidate settings cache
    await logAction(req.user.id, 'UPDATE_CONTACT_SETTINGS', 'Updated website contact, UPI, and financial settings');
    req.app.get('io').emit('settings_updated');
    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    console.error('Error updating site settings:', err);
    res.status(500).json({ error: 'Failed to update settings' });
  }
});

// Admin: Upload new UPI QR Code to Cloudinary and update site_settings
router.post('/upload-qr', authMiddleware, qrUpload.single('qr_image'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No QR image file provided' });
    }

    const qrUrl = req.file.path; // Cloudinary secure URL

    const result = await pool.query(
      `UPDATE site_settings 
       SET upi_qr_url = $1, updated_at = NOW() 
       WHERE id = 1 
       RETURNING *`,
      [qrUrl]
    );

    await cache.del('site:settings');
    await logAction(req.user.id, 'UPLOAD_UPI_QR', `Uploaded new UPI QR code to Cloudinary: ${qrUrl}`);
    req.app.get('io').emit('settings_updated');

    res.json({
      success: true,
      message: 'UPI QR code uploaded to Cloudinary successfully!',
      secure_url: qrUrl,
      settings: result.rows[0]
    });
  } catch (err) {
    console.error('QR upload error:', err);
    res.status(500).json({ error: 'Failed to upload QR code: ' + err.message });
  }
});

// Purge Test Bookings & Customer Data (Admin only)
// Strictly preserves turfs (Cricket & Football), slots, slot_templates, pricing_plans, tournaments, site_settings, and admin/staff users.
router.post('/purge-test-data', authMiddleware, async (req, res) => {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ error: 'Access denied. Only administrators can purge test data.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // 1. Truncate all transactional tables, bookings, payments, and customer activity logs
    await client.query(`
      TRUNCATE 
        bookings,
        payments,
        coupon_redemptions,
        gate_access_logs,
        bank_sms_credits,
        churn_outreach_logs,
        user_loyalty_wallets,
        loyalty_transactions,
        weekly_executive_summaries,
        whatsapp_logs,
        otp_verifications,
        password_resets,
        missed_calls,
        expenses,
        table_sessions
      RESTART IDENTITY CASCADE
    `);

    // 2. Delete customer accounts (role = 'user') - strictly preserve admin and staff
    const deletedUsers = await client.query("DELETE FROM users WHERE role NOT IN ('admin', 'staff') RETURNING id");

    // 3. Reset existing slots so they are immediately available for fresh bookings
    const resetSlots = await client.query('UPDATE slots SET is_available = true RETURNING id');

    await client.query('COMMIT');

    // 4. Invalidate complete Redis cache
    await cache.flush();

    // 5. Log audit trail
    await logAction(
      req.user.id, 
      'PURGE_TEST_DATA', 
      `Purged test data: cleared bookings, payments, customer logs, ${deletedUsers.rowCount} customer accounts, and refreshed ${resetSlots.rowCount} slots. Facilities (Cricket Turf, Football Turf), templates, pricing, and admin accounts preserved.`
    );

    // 6. Broadcast real-time Socket.IO notifications
    const io = req.app.get('io');
    if (io) {
      io.emit('booking_updated');
      io.emit('stats_updated');
      io.emit('loyalty_updated');
      io.emit('settings_updated');
    }

    res.json({
      success: true,
      message: 'All test bookings, payments, stats, and customer accounts have been successfully purged. Facilities, time slots, and admin accounts are preserved.',
      purged: {
        customersDeleted: deletedUsers.rowCount,
        slotsRefreshed: resetSlots.rowCount,
      }
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Purge test data failed:', err);
    res.status(500).json({ error: 'Failed to purge test data: ' + err.message });
  } finally {
    client.release();
  }
});

// Reset Website Data (Danger Zone - Full Factory Reset)
router.post('/reset-data', authMiddleware, async (req, res) => {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ error: 'Access denied. Only administrators can perform factory reset.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // 1. Comprehensive wipe using TRUNCATE CASCADE
    // This targets the root entities and wipes everything dependent via CASCADE
    await client.query(`
      TRUNCATE 
        turfs, 
        gallery_images, 
        testimonials, 
        pricing_plans, 
        slot_templates, 
        table_sessions,
        audit_logs
      RESTART IDENTITY CASCADE
    `);

    // 2. Clean users (keep admin)
    await client.query('DELETE FROM users WHERE role != $1', ['admin']);
    
    await client.query('COMMIT');

    // 3. Invalidate complete Redis cache
    await cache.flush();

    // 4. Log the reset action (in the now empty audit_logs)
    await logAction(req.user.id, 'FACTORY_RESET', 'Complete system reset executed. All data cleared EXCEPT admin account.');
    
    res.json({ success: true, message: 'Website data has been completely reset to factory state' });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Reset failed:', err);
    res.status(500).json({ error: 'Failed to complete factory reset' });
  } finally {
    client.release();
  }
});

// Export Database (JSON)
router.get('/export', authMiddleware, async (req, res) => {
  try {
    const data = {};
    
    const tables = ['users', 'turfs', 'slots', 'bookings', 'payments', 'audit_logs'];
    
    for (const table of tables) {
      const result = await pool.query(`SELECT * FROM ${table}`);
      data[table] = result.rows;
    }

    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', 'attachment; filename=shritrimurti_backup.json');
    res.send(JSON.stringify(data, null, 2));

    await logAction(req.user.id, 'EXPORT_DATA', 'Database exported to JSON');
  } catch (err) {
    console.error('Export failed:', err);
    res.status(500).json({ error: 'Failed to export database' });
  }
});

// Admin: Update Trimurti Coins loyalty settings
router.put('/loyalty', authMiddleware, async (req, res) => {
  const {
    loyalty_enabled,
    loyalty_coins_per_slot,
    loyalty_milestone_target,
    loyalty_coin_value_inr,
  } = req.body;

  try {
    const query = `
      UPDATE site_settings
      SET loyalty_enabled = COALESCE($1, loyalty_enabled),
          loyalty_coins_per_slot = COALESCE($2, loyalty_coins_per_slot),
          loyalty_milestone_target = COALESCE($3, loyalty_milestone_target),
          loyalty_coin_value_inr = COALESCE($4, loyalty_coin_value_inr),
          updated_at = NOW()
      WHERE id = 1
      RETURNING *
    `;
    const result = await pool.query(query, [
      typeof loyalty_enabled === 'boolean' ? loyalty_enabled : null,
      loyalty_coins_per_slot !== undefined ? Number(loyalty_coins_per_slot) : null,
      loyalty_milestone_target !== undefined ? Number(loyalty_milestone_target) : null,
      loyalty_coin_value_inr !== undefined ? Number(loyalty_coin_value_inr) : null,
    ]);

    await cache.del('site:settings');
    await cache.del('site_settings:loyalty');
    await logAction(req.user.id, 'UPDATE_LOYALTY_SETTINGS', `Updated Trimurti Coins settings: ${loyalty_coins_per_slot || 10} coins/slot, ${loyalty_milestone_target || 20} milestone threshold`);
    req.app.get('io').emit('settings_updated');
    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    console.error('Error updating loyalty settings:', err);
    res.status(500).json({ error: 'Failed to update loyalty settings' });
  }
});

module.exports = router;
