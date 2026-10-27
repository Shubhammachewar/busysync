const express = require('express');
const router = express.Router();

/**
 * Jewellery & Bullion Industry Backend Controller
 */

// GET /api/industries/jewellery/overview
router.get('/overview', async (req, res) => {
  try {
    res.json({
      success: true,
      industry: 'JEWELLERY',
      label: 'Jewellery & Bullion',
      features: ['BIS 6-Digit HUID Hallmark', 'Daily Gold Bhav Ticker', 'Gross/Net Weight tare', 'Girvi / Gold Mortgage Loan']
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/industries/jewellery/huid-validate
router.post('/huid-validate', async (req, res) => {
  try {
    const { huid = '' } = req.body || {};
    const clean = String(huid).trim().toUpperCase();
    const isValid = /^[A-Z0-9]{6}$/.test(clean);
    res.json({
      success: true,
      huid: clean,
      isValid,
      message: isValid ? 'Valid 6-digit alphanumeric BIS HUID code' : 'Invalid HUID format (Must be exactly 6 alphanumeric characters)'
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
