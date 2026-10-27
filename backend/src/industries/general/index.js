const express = require('express');
const router = express.Router();

/**
 * General Trade & Retail Industry Backend Controller
 */

// GET /api/industries/general/overview
router.get('/overview', async (req, res) => {
  try {
    res.json({
      success: true,
      industry: 'GENERAL',
      label: 'General Trade & Retail',
      features: ['High-Speed Barcode POS', 'Universal Multi-Group Inventory', 'Customer Loyalty Points', 'Thermal Receipt Printing']
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
