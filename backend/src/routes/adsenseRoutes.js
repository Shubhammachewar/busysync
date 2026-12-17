const express = require('express');
const router = express.Router();
const adsenseService = require('../services/adsenseService');

// 1. Get all AdSense ads with active ad, queue, and 7-day schedule forecast
router.get('/ads', async (req, res) => {
  try {
    const targetDate = req.query.date || new Date().toISOString().split('T')[0];
    const ads = await adsenseService.getAllAds();
    const active = await adsenseService.getActiveAd(targetDate);
    const queue = await adsenseService.getAdQueue();
    const rotationMode = (await adsenseService.getSetting('adsense_rotation_mode')) || 'daily_queue';
    const anchorDate = (await adsenseService.getSetting('adsense_queue_anchor_date')) || '2026-08-21';
    const masterEnabledSetting = await adsenseService.getSetting('adsense_master_enabled');
    const adMasterEnabled = masterEnabledSetting !== 'false' && masterEnabledSetting !== '0';
    const adPlacement = (await adsenseService.getSetting('adsense_ad_placement')) || 'below_invoice';
    const docSendCounter = await adsenseService.getDocSendCounter();
    const upcomingSchedule = await adsenseService.getUpcomingAdSchedule(targetDate, 7);

    return res.json({
      success: true,
      ads,
      activeAd: active,
      targetDate,
      queue,
      rotationMode,
      anchorDate,
      adMasterEnabled,
      adPlacement,
      docSendCounter,
      upcomingSchedule
    });
  } catch (err) {
    console.error('[AdSenseRoutes] Error fetching ads:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 2. Get active AdSense ad dynamically based on date
router.get('/active', async (req, res) => {
  try {
    const targetDate = req.query.date || new Date().toISOString().split('T')[0];
    const activeAd = await adsenseService.getActiveAd(targetDate);
    const rotationMode = (await adsenseService.getSetting('adsense_rotation_mode')) || 'daily_queue';
    const masterEnabledSetting = await adsenseService.getSetting('adsense_master_enabled');
    const adMasterEnabled = masterEnabledSetting !== 'false' && masterEnabledSetting !== '0';
    const docSendCounter = await adsenseService.getDocSendCounter();
    return res.json({ success: true, activeAd, date: targetDate, rotationMode, adMasterEnabled, docSendCounter });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 3. Re-order Ad Rotation Queue (Move Up / Down / Sequence Order)
router.post('/queue/reorder', async (req, res) => {
  try {
    const { orderedIds } = req.body;
    if (!Array.isArray(orderedIds)) {
      return res.status(400).json({ success: false, error: 'orderedIds array is required.' });
    }
    await adsenseService.updateAdQueueOrder(orderedIds);
    const allAds = await adsenseService.getAllAds();
    const queue = await adsenseService.getAdQueue();
    const activeAd = await adsenseService.getActiveAd();
    const docSendCounter = await adsenseService.getDocSendCounter();
    const upcomingSchedule = await adsenseService.getUpcomingAdSchedule(new Date().toISOString().split('T')[0], 7);

    return res.json({
      success: true,
      message: 'Ad queue sequence updated successfully.',
      ads: allAds,
      queue,
      activeAd,
      docSendCounter,
      upcomingSchedule
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 4. Toggle Ad Inclusion in Rotation Queue
router.post('/queue/toggle', async (req, res) => {
  try {
    const { id, in_queue } = req.body;
    if (!id) return res.status(400).json({ success: false, error: 'Ad ID is required.' });
    await adsenseService.toggleAdInQueue(id, in_queue !== undefined ? in_queue : 1);
    const allAds = await adsenseService.getAllAds();
    const queue = await adsenseService.getAdQueue();
    const activeAd = await adsenseService.getActiveAd();
    const docSendCounter = await adsenseService.getDocSendCounter();
    const upcomingSchedule = await adsenseService.getUpcomingAdSchedule(new Date().toISOString().split('T')[0], 7);

    return res.json({
      success: true,
      message: 'Ad queue status updated.',
      ads: allAds,
      queue,
      activeAd,
      docSendCounter,
      upcomingSchedule
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 4b. Manually advance Document Send Counter (Test / Skip)
router.post('/queue/advance', async (req, res) => {
  try {
    const { counter, activeAd } = await adsenseService.advanceDocCounter();
    const upcomingSchedule = await adsenseService.getUpcomingAdSchedule(new Date().toISOString().split('T')[0], 7);
    return res.json({
      success: true,
      message: `Document banner advanced to #${counter + 1}`,
      docSendCounter: counter,
      activeAd,
      upcomingSchedule
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 4c. Reset Document Send Counter
router.post('/queue/reset-counter', async (req, res) => {
  try {
    const { counter, activeAd } = await adsenseService.resetDocCounter();
    const upcomingSchedule = await adsenseService.getUpcomingAdSchedule(new Date().toISOString().split('T')[0], 7);
    return res.json({
      success: true,
      message: 'Document send counter reset to 0.',
      docSendCounter: counter,
      activeAd,
      upcomingSchedule
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 5. Update AdSense Rotation & Master Settings
router.post('/settings', async (req, res) => {
  try {
    const { rotation_mode, anchor_date, master_enabled, ad_placement } = req.body;
    if (rotation_mode) {
      await adsenseService.setSetting('adsense_rotation_mode', String(rotation_mode));
    }
    if (anchor_date) {
      await adsenseService.setSetting('adsense_queue_anchor_date', String(anchor_date));
    }
    if (master_enabled !== undefined) {
      await adsenseService.setSetting('adsense_master_enabled', master_enabled ? 'true' : 'false');
    }
    if (ad_placement) {
      await adsenseService.setSetting('adsense_ad_placement', String(ad_placement));
    }

    const rotationMode = (await adsenseService.getSetting('adsense_rotation_mode')) || 'daily_queue';
    const anchorDate = (await adsenseService.getSetting('adsense_queue_anchor_date')) || '2026-08-21';
    const masterEnabledSetting = await adsenseService.getSetting('adsense_master_enabled');
    const adMasterEnabled = masterEnabledSetting !== 'false' && masterEnabledSetting !== '0';
    const adPlacement = (await adsenseService.getSetting('adsense_ad_placement')) || 'below_invoice';
    const docSendCounter = await adsenseService.getDocSendCounter();
    const activeAd = await adsenseService.getActiveAd();
    const upcomingSchedule = await adsenseService.getUpcomingAdSchedule(new Date().toISOString().split('T')[0], 7);

    return res.json({
      success: true,
      message: 'AdSense settings saved successfully.',
      rotationMode,
      anchorDate,
      adMasterEnabled,
      adPlacement,
      docSendCounter,
      activeAd,
      upcomingSchedule
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 6. Get 7-Day Upcoming Ad Schedule Forecast
router.get('/schedule', async (req, res) => {
  try {
    const startDate = req.query.startDate || new Date().toISOString().split('T')[0];
    const days = parseInt(req.query.days, 10) || 7;
    const schedule = await adsenseService.getUpcomingAdSchedule(startDate, days);
    return res.json({ success: true, schedule, startDate, days });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 7. Save / Create / Update an Image AdSense ad
router.post('/ads', async (req, res) => {
  try {
    const {
      id, name, image_data, image_fit, ad_placement, start_date, end_date,
      is_active, queue_order, in_queue, assigned_days,
      action_url, action_phone, action_label, sponsor_name, sponsor_rate_per_view,
      company_id, target_group
    } = req.body;
    if (!name && !image_data) {
      return res.status(400).json({ success: false, error: 'Ad Name and Image are required.' });
    }
    const savedAd = await adsenseService.saveAd({
      id, name, image_data, image_fit,
      ad_placement: ad_placement || 'below_invoice',
      start_date, end_date, is_active, queue_order, in_queue, assigned_days,
      action_url, action_phone, action_label, sponsor_name, sponsor_rate_per_view,
      company_id, target_group
    });
    const allAds = await adsenseService.getAllAds();
    const activeAd = await adsenseService.getActiveAd();
    const queue = await adsenseService.getAdQueue();
    const upcomingSchedule = await adsenseService.getUpcomingAdSchedule(new Date().toISOString().split('T')[0], 7);

    return res.json({ success: true, ad: savedAd, ads: allAds, activeAd, queue, upcomingSchedule });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 8. Set / Toggle Active Ad
router.post('/active', async (req, res) => {
  try {
    const { id, is_active } = req.body;
    if (!id) return res.status(400).json({ success: false, error: 'Ad ID is required.' });
    await adsenseService.setActiveAd(id, is_active !== undefined ? is_active : 1);
    const activeAd = await adsenseService.getActiveAd();
    const allAds = await adsenseService.getAllAds();
    const queue = await adsenseService.getAdQueue();
    const upcomingSchedule = await adsenseService.getUpcomingAdSchedule(new Date().toISOString().split('T')[0], 7);

    return res.json({ success: true, activeAd, ads: allAds, queue, upcomingSchedule });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 9. Delete an AdSense ad
router.delete('/ads/:id', async (req, res) => {
  try {
    const { id } = req.params;
    await adsenseService.deleteAd(id);
    const allAds = await adsenseService.getAllAds();
    const activeAd = await adsenseService.getActiveAd();
    const queue = await adsenseService.getAdQueue();
    const upcomingSchedule = await adsenseService.getUpcomingAdSchedule(new Date().toISOString().split('T')[0], 7);

    return res.json({ success: true, message: 'Ad campaign deleted successfully.', ads: allAds, activeAd, queue, upcomingSchedule });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 10. Toggle Active Ad (UI alias)
router.post('/ads/toggle-active', async (req, res) => {
  try {
    const { id, is_active } = req.body;
    if (!id) return res.status(400).json({ success: false, error: 'Ad ID is required.' });
    await adsenseService.setActiveAd(id, is_active !== undefined ? is_active : 1);
    const activeAd = await adsenseService.getActiveAd();
    const allAds = await adsenseService.getAllAds();
    const queue = await adsenseService.getAdQueue();
    const upcomingSchedule = await adsenseService.getUpcomingAdSchedule(new Date().toISOString().split('T')[0], 7);
    return res.json({ success: true, activeAd, ads: allAds, queue, upcomingSchedule });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 11. Track Ad Impression & Click + Sponsor Performance Report
router.post('/ads/:id/impression', async (req, res) => {
  try {
    const updated = await adsenseService.recordAdImpression(req.params.id);
    return res.json({ success: true, updated });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/ads/:id/click', async (req, res) => {
  try {
    const ad = await adsenseService.recordAdClick(req.params.id);
    return res.json({ success: true, ad });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/ads/:id/click', async (req, res) => {
  try {
    const ad = await adsenseService.recordAdClick(req.params.id);
    if (ad && ad.action_url && /^https?:\/\//i.test(ad.action_url)) {
      return res.redirect(ad.action_url);
    }
    return res.json({ success: true, ad });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/reports/sponsor-performance', async (req, res) => {
  try {
    const report = await adsenseService.getAdAnalytics(req.query.companyId || null);
    return res.json({ success: true, ...report });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
