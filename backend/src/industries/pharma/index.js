const express = require('express');
const router = express.Router();

/**
 * Pharmacy & Healthcare Industry Backend Controller
 */

// GET /api/industries/pharma/overview
router.get('/overview', async (req, res) => {
  try {
    res.json({
      success: true,
      industry: 'PHARMA',
      label: 'Pharmacy & Healthcare',
      features: ['Drug Form 20/21 & 20B/21B Registers', 'Schedule H1 Narcotics Audit', 'Near-Expiry Stock Alerts', 'Prescription Link']
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/industries/pharma/compliance-check
router.get('/compliance-check', async (req, res) => {
  try {
    res.json({
      success: true,
      mandatedRegisters: ['FORM_20', 'FORM_21', 'SCHEDULE_H1', 'NDPS_QUOTA'],
      guidelines: 'Schedule H1 registers must preserve Prescribing Doctor Name, Patient Name, Drug Batch No, and Quantity for 3 years.'
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
