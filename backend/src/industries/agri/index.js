const express = require('express');
const router = express.Router();

/**
 * Agriculture & Agro-Inputs Industry Backend Controller
 */

// GET /api/industries/agri/overview
router.get('/overview', async (req, res) => {
  try {
    res.json({
      success: true,
      industry: 'AGRI',
      label: 'Agriculture & Agro-Inputs',
      features: ['Crop Scheduler', 'Sathi Seed Integration', 'mFMS Subsidy ID', 'Form O & A2 Audit Registers']
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/industries/agri/statutory-summary
router.get('/statutory-summary', async (req, res) => {
  try {
    res.json({
      success: true,
      complianceState: 'MAHARASHTRA_AGRI_DEPT',
      requiredLicences: ['INSECTICIDE', 'SEED', 'FERTILIZER_RETAIL', 'FERTILIZER_WHOLESALE', 'mFMS_POS']
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
