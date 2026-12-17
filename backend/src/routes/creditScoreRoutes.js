'use strict';

const express = require('express');
const router = express.Router();
const vyapaarCreditController = require('../controllers/vyapaarCreditController');

// 1. Executive Credit Portfolio Summary
router.get('/summary', vyapaarCreditController.getSummary);

// 2. Paginated Customer Credit Ratings List
router.get('/customers', vyapaarCreditController.getCustomers);

// 3. Customer Deep-Dive Credit Profile
router.get('/customer/:accountCode', vyapaarCreditController.getCustomerProfile);

// 4. Real-time POS / Billing Bad Debt Shield Check
router.get('/check/:accountCode', vyapaarCreditController.checkPartyStatus);

// 5. Update Credit Limit / Lockout Overrides
router.post('/override', vyapaarCreditController.updateOverride);

// 6. WhatsApp Credit Health Advisory
router.post('/whatsapp-advisory', vyapaarCreditController.sendWhatsAppAdvisory);

// 7. Multi-Tab Excel Audit Export
router.get('/export-excel', vyapaarCreditController.exportExcel);
router.post('/export-excel', vyapaarCreditController.exportExcel);

module.exports = router;

