const express = require('express');
const router = express.Router();

const agriRoutes = require('./agri');
const liquorRoutes = require('./liquor');
const jewelleryRoutes = require('./jewellery');
const hardwareRoutes = require('./hardware');
const pharmaRoutes = require('./pharma');
const generalRoutes = require('./general');

// Mount domain routes
router.use('/agri', agriRoutes);
router.use('/liquor', liquorRoutes);
router.use('/jewellery', jewelleryRoutes);
router.use('/hardware', hardwareRoutes);
router.use('/pharma', pharmaRoutes);
router.use('/general', generalRoutes);

// GET /api/industries/list - Get all available industry verticals
router.get('/list', (req, res) => {
  res.json({
    success: true,
    industries: [
      { code: 'AGRI', label: 'Agriculture & Agro-Inputs', icon: '🌾' },
      { code: 'LIQUOR', label: 'Retail Liquor & Beverages', icon: '🍷' },
      { code: 'JEWELLERY', label: 'Jewellery & Bullion', icon: '✨' },
      { code: 'HARDWARE', label: 'Hardware & Sanitaryware', icon: '🔩' },
      { code: 'PHARMA', label: 'Pharmacy & Healthcare', icon: '💊' },
      { code: 'GENERAL', label: 'General Trade & Retail', icon: '🏢' }
    ]
  });
});

module.exports = router;
