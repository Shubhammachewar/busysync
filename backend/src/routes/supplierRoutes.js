const express = require('express');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const router = express.Router();
const { requireSupplierOrAdmin } = require('../middleware/authMiddleware');

// GET /api/supplier/dashboard
// Protected by requireSupplierOrAdmin
router.get('/dashboard', requireSupplierOrAdmin, async (req, res) => {
  try {
    let { phone, username } = req.query;

    // Security check: If authenticated user is a SUPPLIER, strictly enforce their own identity!
    if (req.user && req.user.role === 'SUPPLIER') {
      phone = req.user.phone || phone;
      username = req.user.accountCode || username;
    }

    // Normalize phone to match mobileNo in database
    if (phone && phone.startsWith('91') && phone.length === 12) {
      phone = phone.slice(2);
    }

    // Find the account matching the mobile number or username
    let account = null;
    if (phone) {
      const tenDigits = String(phone).replace(/\D/g, '').slice(-10);
      account = await prisma.account.findFirst({
        where: { mobileNo: { contains: tenDigits } }
      });
    } else if (username) {
      account = await prisma.account.findFirst({
        where: {
          OR: [
            { mobileNo: { contains: String(username).trim() } },
            { masterCode: { equals: String(username).trim() } },
            { name: { contains: String(username).trim() } }
          ]
        }
      });
    }

    if (!account) {
      return res.status(404).json({
        success: false,
        error: 'Account not found. Please verify your registered Mobile Number / ID.'
      });
    }

    // Fetch Ledger Account (Vouchers linked to this account)
    const vouchers = await prisma.voucher.findMany({
      where: {
        OR: [
          { accountCode: account.masterCode },
          { accountCode2: account.masterCode }
        ]
      },
      orderBy: { date: 'desc' },
      take: 100,
      include: {
        items: true
      }
    });

    const isCustomer = account.parentGrp && account.parentGrp.toLowerCase().includes('debtor');
    const accountType = isCustomer ? 'Customer' : 'Supplier';

    let runningBalance = account.openingBal || 0;
    const ledger = vouchers.reverse().map(v => {
      let debit = 0;
      let credit = 0;

      // Determine if debit or credit based on voucher type and account field
      if (['Purchase', 'Sales Return'].includes(v.type) && v.accountCode2 === account.masterCode) {
        credit = v.totalAmt;
      } else if (['Payment'].includes(v.type) && v.accountCode2 === account.masterCode) {
        debit = v.totalAmt;
      } else if (['Sales', 'Purchase Return'].includes(v.type) && v.accountCode2 === account.masterCode) {
        debit = v.totalAmt;
      } else if (['Receipt'].includes(v.type) && v.accountCode2 === account.masterCode) {
        credit = v.totalAmt;
      } else {
        if (v.accountCode === account.masterCode) {
          debit = v.totalAmt;
        } else {
          credit = v.totalAmt;
        }
      }

      runningBalance = runningBalance + debit - credit;

      return {
        id: v.vchCode || v.id.toString(),
        date: new Date(v.date).toISOString().split('T')[0],
        particulars: `${v.type} - ${v.shortNarration || 'No description'}`,
        debit,
        credit,
        balance: runningBalance
      };
    }).reverse();

    // Fetch Stock/Products
    const itemCodes = new Set();
    vouchers.forEach(v => {
      if (isCustomer && ['Sales', 'Sales Return'].includes(v.type)) {
        v.items.forEach(i => { if (i.itemCode) itemCodes.add(i.itemCode); });
      } else if (!isCustomer && ['Purchase', 'Purchase Return'].includes(v.type)) {
        v.items.forEach(i => { if (i.itemCode) itemCodes.add(i.itemCode); });
      }
    });

    const stock = [];
    if (itemCodes.size > 0) {
      const dbItems = await prisma.item.findMany({
        where: { itemCode: { in: Array.from(itemCodes) } },
        include: { batches: true }
      });

      dbItems.forEach((item) => {
        const totalQty = item.openingStock + item.batches.reduce((sum, b) => sum + (b.closingStock || 0), 0);
        stock.push({
          id: item.id,
          product: item.name,
          warehouse: 'Main Hub',
          qty: totalQty,
          minQty: 50,
          status: totalQty < 50 ? 'Low Stock' : 'Healthy'
        });
      });
    }

    res.json({
      success: true,
      data: {
        stock,
        ledger,
        bills: [],
        balance: runningBalance,
        accountName: account.name,
        accountType
      }
    });

  } catch (err) {
    console.error('Supplier Dashboard error:', err);
    res.status(500).json({ success: false, error: 'Internal Server Error' });
  }
});

module.exports = router;
