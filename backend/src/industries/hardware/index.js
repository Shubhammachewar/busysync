const express = require('express');
const router = express.Router();

/**
 * Hardware & Sanitaryware Industry Backend Controller
 */

// GET /api/industries/hardware/overview
router.get('/overview', async (req, res) => {
  try {
    res.json({
      success: true,
      industry: 'HARDWARE',
      label: 'Hardware & Sanitaryware',
      features: ['Multi-Unit Conversions', 'Contractor Influencer Payouts', 'Project / Site Delivery Ledgers', 'Challan Aggregator']
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/industries/hardware/convert-units
router.post('/convert-units', async (req, res) => {
  try {
    const { lengthFt = 0, widthFt = 0, thicknessMm = 0, density = 7.85 } = req.body || {};
    const lengthMtr = lengthFt * 0.3048;
    const widthMtr = widthFt * 0.3048;
    const thicknessMtr = thicknessMm / 1000;
    const volumeM3 = lengthMtr * widthMtr * thicknessMtr;
    const weightKg = volumeM3 * (density * 1000);
    const sqFt = lengthFt * widthFt;

    res.json({
      success: true,
      sqFt: Number(sqFt.toFixed(2)),
      weightKg: Number(weightKg.toFixed(2)),
      weightMT: Number((weightKg / 1000).toFixed(4))
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
