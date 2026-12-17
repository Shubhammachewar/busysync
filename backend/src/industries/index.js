const express = require('express');
const router = express.Router();

const agriRoutes = require('./agri');

router.use('/agri', agriRoutes);

// GET /api/industries/list - Agriculture vertical
router.get('/list', (req, res) => {
  res.json({
    success: true,
    industries: [
      { code: 'AGRI', label: 'Agriculture & Agro-Inputs', icon: '🌾' }
    ]
  });
});

module.exports = router;
