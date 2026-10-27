const express = require('express');
const router = express.Router();
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

// Comprehensive mappings of all available fields
const AVAILABLE_MODELS = {
  Voucher: {
    label: 'Vouchers (Sales, Purchase, Payments)',
    fields: [
      { key: 'vchCode', label: 'Voucher Code', type: 'string' },
      { key: 'type', label: 'Voucher Type', type: 'string' },
      { key: 'vchNo', label: 'Voucher No', type: 'string' },
      { key: 'date', label: 'Date', type: 'date' },
      { key: 'partyName', label: 'Customer/Party Name', type: 'string' },
      { key: 'accountCodeName', label: 'Primary Account Name', type: 'string' },
      { key: 'accountCode', label: 'Primary Account Code', type: 'string' },
      { key: 'accountCode2Name', label: 'Secondary Account Name', type: 'string' },
      { key: 'accountCode2', label: 'Secondary Account Code', type: 'string' },
      { key: 'mobileNo', label: 'Mobile Number', type: 'string' },
      { key: 'address', label: 'Address', type: 'string' },
      { key: 'totalAmt', label: 'Total Amount', type: 'number' },
      { key: 'settledAmt', label: 'Settled Amount', type: 'number' },
      { key: 'shortNarration', label: 'Short Narration', type: 'string' },
      { key: 'longNarration', label: 'Long Narration', type: 'string' },
      { key: 'instType', label: 'Instrument Type', type: 'string' },
      { key: 'instNo', label: 'Instrument Number', type: 'string' },
      { key: 'refBillNo', label: 'Ref Bill No', type: 'string' },
      { key: 'refBillAmount', label: 'Ref Bill Amount', type: 'number' }
    ]
  },
  VoucherItem: {
    label: 'Voucher Items (Detailed Sales/Purchase)',
    fields: [
      { key: 'itemName', label: 'Item Name', type: 'string' },
      { key: 'qty', label: 'Quantity', type: 'number' },
      { key: 'amount', label: 'Amount', type: 'number' },
      { key: 'voucher_partyName', label: 'Customer/Party Name (Joined)', type: 'string' },
      { key: 'itemCode', label: 'Item Code', type: 'string' },
      { key: 'voucherId', label: 'Voucher ID', type: 'number' },
      { key: 'batchNumber', label: 'Batch Number', type: 'string' },
      { key: 'expiryDate', label: 'Expiry Date', type: 'date' },
      // Virtual joined fields from Voucher
      { key: 'voucher_date', label: 'Voucher Date (Joined)', type: 'date' },
      { key: 'voucher_type', label: 'Voucher Type (Joined)', type: 'string' },
      { key: 'voucher_vchNo', label: 'Voucher No (Joined)', type: 'string' },
      { key: 'voucher_mobileNo', label: 'Customer Mobile (Joined)', type: 'string' },
      { key: 'voucher_address', label: 'Customer Address (Joined)', type: 'string' },
      { key: 'voucher_partyName', label: 'Party Name (Joined)', type: 'string' }
    ]
  },
  Account: {
    label: 'Accounts & Customers',
    fields: [
      { key: 'masterCode', label: 'Account Code', type: 'string' },
      { key: 'name', label: 'Account Name', type: 'string' },
      { key: 'parentGrp', label: 'Account Group', type: 'string' },
      { key: 'mobileNo', label: 'Mobile No', type: 'string' },
      { key: 'address', label: 'Address', type: 'string' },
      { key: 'gstNo', label: 'GST Number', type: 'string' },
      { key: 'panNo', label: 'PAN Number', type: 'string' },
      { key: 'aadharNo', label: 'Aadhar Number', type: 'string' },
      { key: 'dob', label: 'Date of Birth', type: 'string' },
      { key: 'anniversary', label: 'Anniversary', type: 'string' },
      { key: 'openingBal', label: 'Opening Balance', type: 'number' },
      { key: 'creditDays', label: 'Credit Days', type: 'number' },
      { key: 'creditLimit', label: 'Credit Limit', type: 'number' }
    ]
  },
  Item: {
    label: 'Inventory Items',
    fields: [
      { key: 'itemCode', label: 'Item Code', type: 'string' },
      { key: 'name', label: 'Item Name', type: 'string' },
      { key: 'parentGrp', label: 'Category / Group', type: 'string' },
      { key: 'mfgData', label: 'Manufacturer Data', type: 'string' },
      { key: 'hsnCode', label: 'HSN Code', type: 'string' },
      { key: 'taxCategory', label: 'Tax Category', type: 'string' },
      { key: 'openingStock', label: 'Opening Stock', type: 'number' }
    ]
  },
  Batch: {
    label: 'Inventory Batches',
    fields: [
      { key: 'batchNumber', label: 'Batch Number', type: 'string' },
      { key: 'itemCode', label: 'Item Code', type: 'string' },
      { key: 'itemName', label: 'Item Name (Joined)', type: 'string' },
      { key: 'closingStock', label: 'Closing Stock', type: 'number' },
      { key: 'mfgDate', label: 'Mfg Date', type: 'date' },
      { key: 'expiryDate', label: 'Expiry Date', type: 'date' }
    ]
  },
  ScheduledMessage: {
    label: 'WhatsApp Message Queue & Logs',
    fields: [
      { key: 'customerName', label: 'Customer Name', type: 'string' },
      { key: 'mobileNo', label: 'Mobile No', type: 'string' },
      { key: 'status', label: 'Status', type: 'string' },
      { key: 'messageType', label: 'Message Type', type: 'string' },
      { key: 'scheduledDate', label: 'Scheduled Date', type: 'date' },
      { key: 'message', label: 'Message Content', type: 'string' }
    ]
  },
  CustomerLoyalty: {
    label: 'Customer Loyalty Points',
    fields: [
      { key: 'accountCode', label: 'Account Code', type: 'string' },
      { key: 'accountName', label: 'Account Name (Joined)', type: 'string' },
      { key: 'totalPoints', label: 'Total Points', type: 'number' },
      { key: 'updatedAt', label: 'Last Updated', type: 'date' }
    ]
  },
  VoucherBillSundry: {
    label: 'Voucher Bill Sundries (Taxes & Extra Charges)',
    fields: [
      { key: 'voucherId', label: 'Voucher ID', type: 'number' },
      { key: 'sundryCode', label: 'Sundry Code', type: 'string' },
      { key: 'name', label: 'Sundry Name', type: 'string' },
      { key: 'rate', label: 'Rate/Percent', type: 'number' },
      { key: 'amount', label: 'Amount', type: 'number' }
    ]
  },
  PosSettlement: {
    label: 'POS Settlements (Payment Breakdowns)',
    fields: [
      { key: 'voucherId', label: 'Voucher ID', type: 'number' },
      { key: 'cashAmt', label: 'Cash Amount', type: 'number' },
      { key: 'chequeAmt', label: 'Cheque Amount', type: 'number' },
      { key: 'ccAmt1', label: 'Credit Card / UPI 1', type: 'number' },
      { key: 'ccAmt2', label: 'Credit Card / UPI 2', type: 'number' },
      { key: 'cashAccCode', label: 'Cash Account Code', type: 'string' }
    ]
  },
  SyncLog: {
    label: 'Data Sync Logs',
    fields: [
      { key: 'companyCode', label: 'Company Code', type: 'string' },
      { key: 'mode', label: 'Sync Mode', type: 'string' },
      { key: 'status', label: 'Status', type: 'string' },
      { key: 'vouchersSynced', label: 'Vouchers Synced', type: 'number' },
      { key: 'itemsSynced', label: 'Items Synced', type: 'number' },
      { key: 'errorMessage', label: 'Error Details', type: 'string' },
      { key: 'createdAt', label: 'Sync Date', type: 'date' }
    ]
  },
  MessageLog: {
    label: 'Raw Communication Logs',
    fields: [
      { key: 'recipientPhone', label: 'Recipient Phone', type: 'string' },
      { key: 'type', label: 'Message Type', type: 'string' },
      { key: 'status', label: 'Status', type: 'string' },
      { key: 'content', label: 'Content', type: 'string' },
      { key: 'errorMessage', label: 'Error Message', type: 'string' },
      { key: 'createdAt', label: 'Sent At', type: 'date' }
    ]
  },
  ChatbotLog: {
    label: 'AI Chatbot Activity Logs',
    fields: [
      { key: 'mobileNo', label: 'Customer Mobile', type: 'string' },
      { key: 'incomingMsg', label: 'Incoming Message', type: 'string' },
      { key: 'replyMsg', label: 'Bot Reply', type: 'string' },
      { key: 'status', label: 'Status', type: 'string' },
      { key: 'createdAt', label: 'Timestamp', type: 'date' }
    ]
  },
  WhatsAppGroupMember: {
    label: 'WhatsApp Group Members',
    fields: [
      { key: 'groupName', label: 'Group Name', type: 'string' },
      { key: 'mobileNo', label: 'Mobile No', type: 'string' },
      { key: 'partyName', label: 'Party Name', type: 'string' },
      { key: 'status', label: 'Status', type: 'string' },
      { key: 'addedAt', label: 'Date Added', type: 'date' }
    ]
  },
  CustomerFeedback: {
    label: 'Customer Feedback & Ratings',
    fields: [
      { key: 'customerName', label: 'Customer Name', type: 'string' },
      { key: 'mobileNo', label: 'Mobile No', type: 'string' },
      { key: 'voucherNo', label: 'Invoice No', type: 'string' },
      { key: 'voucherAmount', label: 'Invoice Amount', type: 'number' },
      { key: 'rating', label: 'Rating (1-5)', type: 'number' },
      { key: 'feedbackComment', label: 'Comments', type: 'string' },
      { key: 'status', label: 'Status', type: 'string' }
    ]
  },
  DiscountCalculation: {
    label: 'Advanced Discount Worksheets',
    fields: [
      { key: 'title', label: 'Title', type: 'string' },
      { key: 'partyNames', label: 'Party Name', type: 'string' },
      { key: 'grossPurchaseValue', label: 'Gross Purchase', type: 'number' },
      { key: 'totalDiscountEarned', label: 'Total Discount Earned', type: 'number' },
      { key: 'status', label: 'Status', type: 'string' },
      { key: 'createdAt', label: 'Date Calculated', type: 'date' }
    ]
  }
};

// GET /api/report-builder/models
router.get('/models', (req, res) => {
  res.json(AVAILABLE_MODELS);
});

// POST /api/report-builder/query
router.post('/query', async (req, res) => {
  try {
    const { model, selectedFields, filters, dateRange, limit = 500 } = req.body;
    const companyId = req.query.companyId || req.body.companyId;
    const financialYearId = req.query.financialYearId || req.query.fyId || req.body.financialYearId;
    
    if (!model || !AVAILABLE_MODELS[model]) {
      return res.status(400).json({ error: 'Invalid or missing model' });
    }

    const modelName = model.charAt(0).toLowerCase() + model.slice(1);
    
    // Build Where Clause
    let where = {};
    
    if (financialYearId && financialYearId !== 'all') {
      // Models that strictly depend on financial year
      if (['Voucher', 'VoucherItem', 'Batch', 'VoucherBillSundry'].includes(model)) {
        where.financialYearId = financialYearId;
      }
    }
    
    if (companyId) {
      if (['Account', 'Item', 'Batch', 'Company'].includes(model)) {
        where.companyId = companyId;
      }
    }

    // Apply Date Range
    if (dateRange && dateRange.startDate && dateRange.endDate) {
      if (model === 'Voucher') {
         where.date = { gte: new Date(dateRange.startDate), lte: new Date(dateRange.endDate) };
      } else if (model === 'VoucherItem') {
         where.voucher = { date: { gte: new Date(dateRange.startDate), lte: new Date(dateRange.endDate) } };
      } else if (model === 'ScheduledMessage') {
         where.scheduledDate = { gte: new Date(dateRange.startDate), lte: new Date(dateRange.endDate) };
      }
    }

    // Apply dynamic exact/contains filters
    if (filters && Array.isArray(filters)) {
      filters.forEach(f => {
         if (f.field && f.value) {
            where[f.field] = { contains: f.value };
         }
      });
    }

    let queryOptions = {
       where,
       take: parseInt(limit, 10),
    };

    // Includes for relational data mapping
    if (model === 'VoucherItem') queryOptions.include = { voucher: true };
    if (model === 'Batch') queryOptions.include = { item: { select: { name: true } } };
    if (model === 'CustomerLoyalty') queryOptions.include = { account: { select: { name: true } } };

    console.log(`[Report Builder] Querying ${model} with constraints:`, JSON.stringify(where));
    
    const data = await prisma[modelName].findMany(queryOptions);

    // Build items map if querying VoucherItem for itemName mapping
    let itemsMap = {};
    if (model === 'VoucherItem' && selectedFields.includes('itemName')) {
        const itemCodes = [...new Set(data.map(d => d.itemCode).filter(Boolean))];
        if (itemCodes.length > 0) {
            const items = await prisma.item.findMany({ where: { itemCode: { in: itemCodes } }, select: { itemCode: true, name: true }});
            items.forEach(i => itemsMap[i.itemCode] = i.name);
        }
    }

    // Build accounts map if querying Voucher for account names
    let accountsMap = {};
    if (model === 'Voucher' && (selectedFields.includes('accountCodeName') || selectedFields.includes('accountCode2Name'))) {
        const accCodes = [...new Set([...data.map(d => d.accountCode), ...data.map(d => d.accountCode2)].filter(Boolean))];
        if (accCodes.length > 0) {
            const accounts = await prisma.account.findMany({ where: { masterCode: { in: accCodes } }, select: { masterCode: true, name: true }});
            accounts.forEach(a => accountsMap[a.masterCode] = a.name);
        }
    }

    // Map output to requested fields seamlessly (flattening relational fields)
    const formattedData = data.map(item => {
        let flatItem = { ...item };
        
        // VoucherItem -> voucher.*
        if (item.voucher) {
            flatItem['voucher_date'] = item.voucher.date;
            flatItem['voucher_partyName'] = item.voucher.partyName;
            flatItem['voucher_type'] = item.voucher.type;
            flatItem['voucher_vchNo'] = item.voucher.vchNo;
            flatItem['voucher_mobileNo'] = item.voucher.mobileNo;
            flatItem['voucher_address'] = item.voucher.address;
            delete flatItem.voucher;
        }

        // Map Account Names for Voucher
        if (model === 'Voucher') {
            flatItem.accountCodeName = flatItem.accountCode && accountsMap[flatItem.accountCode] ? accountsMap[flatItem.accountCode] : '-';
            flatItem.accountCode2Name = flatItem.accountCode2 && accountsMap[flatItem.accountCode2] ? accountsMap[flatItem.accountCode2] : '-';
        }
        
        // Map Item Name for VoucherItem
        if (model === 'VoucherItem') {
            flatItem.itemName = flatItem.itemCode && itemsMap[flatItem.itemCode] ? itemsMap[flatItem.itemCode] : '-';
        }

        // Map Item Name for Batch
        if (model === 'Batch' && item.item) {
            flatItem.itemName = item.item.name;
            delete flatItem.item;
        }

        // Map Account Name for Loyalty
        if (model === 'CustomerLoyalty' && item.account) {
            flatItem.accountName = item.account.name;
            delete flatItem.account;
        }

        return flatItem;
    });

    res.json({ success: true, count: formattedData.length, data: formattedData });
  } catch (error) {
    console.error('[Report Builder Error]', error);
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
