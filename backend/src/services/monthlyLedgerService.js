const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { calculateOutstandingBalances } = require('../utils/outstandingHelper');
const { generateUpiLink } = require('../utils/busyMessageFormatter');
const pdfService = require('./pdfService');
const whatsappService = require('./whatsappService');
const { roundCurrency } = require('../utils/precisionMath');

/**
 * Monthly Ledger Automated Dispatch Service
 * Recovers pending dues at the start of every month by delivering itemized bilingual
 * statements with instant 1-tap NPCI UPI payment links.
 */
class MonthlyLedgerService {

  /**
   * Fetch all debtors with balance >= minBalance
   */
  async getMonthlyDebtors({ minBalance = 500, companyId, fyId } = {}) {
    // 1. Resolve company and active FY if not provided
    let targetCompanyId = companyId;
    if (!targetCompanyId) {
      const activeComp = await prisma.company.findFirst({
        orderBy: { updatedAt: 'desc' }
      });
      if (activeComp) targetCompanyId = activeComp.id;
    }

    let targetFyId = fyId;
    if (!targetFyId && targetCompanyId) {
      const activeFy = await prisma.financialYear.findFirst({
        where: { companyId: targetCompanyId },
        orderBy: { startDate: 'desc' }
      });
      if (activeFy) targetFyId = activeFy.id;
    }

    // 2. Fetch settings for UPI and Shop details
    const setting = await prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } }) || {};
    const shopName = setting.busyShopName || 'BusySync Merchant';
    const upiId = (setting.busyUpiId || '').trim();

    // 3. Compute exact outstanding balances with all counter settlement logic
    const allPartiesMap = await calculateOutstandingBalances(
      prisma,
      targetCompanyId,
      targetFyId ? [targetFyId] : null
    );

    const eligibleDebtors = [];
    let totalOutstanding = 0;

    for (const key of Object.keys(allPartiesMap)) {
      const party = allPartiesMap[key];
      if (!party) continue;

      const balance = roundCurrency(party.balance || 0);
      if (balance >= minBalance) {
        // Clean mobile number
        const rawPhone = String(party.mobileNo || '').replace(/[^0-9]/g, '');
        const validPhone = rawPhone.length >= 10 ? rawPhone.slice(-10) : '';

        const upiLink = upiId ? generateUpiLink(upiId, shopName, balance) : '';

        eligibleDebtors.push({
          partyName: party.name,
          accountCode: party.accountCode,
          parentGrp: party.parentGrp,
          mobileNo: party.mobileNo || '',
          cleanPhone: validPhone,
          hasValidPhone: Boolean(validPhone),
          balance,
          upiLink,
          address: party.address || ''
        });

        totalOutstanding += balance;
      }
    }

    // Sort by largest balance first
    eligibleDebtors.sort((a, b) => b.balance - a.balance);

    return {
      companyId: targetCompanyId,
      financialYearId: targetFyId,
      shopName,
      upiId,
      minBalance,
      totalDebtors: eligibleDebtors.length,
      debtorsWithPhone: eligibleDebtors.filter(d => d.hasValidPhone).length,
      totalOutstanding: roundCurrency(totalOutstanding),
      debtors: eligibleDebtors
    };
  }

  /**
   * Build bilingual statement message
   */
  buildStatementMessage({ partyName, shopName, balance, upiLink, upiId, language = 'MARATHI' }) {
    const formattedAmt = Number(balance || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
    const cleanShop = shopName || 'आमचे दुकान';

    const upiBlock = upiLink ? (
      language === 'MARATHI'
        ? `\n📲 *PhonePe / Google Pay / BHIM द्वारे त्वरित पेमेंट करा:*\n${upiLink}\n`
        : language === 'HINDI'
        ? `\n📲 *PhonePe / Google Pay / BHIM द्वारा तुरंत भुगतान करें:*\n${upiLink}\n`
        : `\n📲 *Pay Instantly via UPI (PhonePe / GPay / Paytm):*\n${upiLink}\n`
    ) : (upiId ? `\n💳 *UPI ID:* ${upiId}\n` : '');

    if (language === 'HINDI') {
      return (
`नमस्ते *${partyName}* जी,

*${cleanShop}* की ओर से आपका मासिक खाता विवरण (Monthly Statement):

🔹 *कुल बकाया राशि (Outstanding Balance):* ₹${formattedAmt}
${upiBlock}
📄 आपका विस्तृत खाता लेजर PDF साथ में संलग्न है।
कृपया इस माह के आरंभ में बकाया राशि का भुगतान कर सहयोग करें।

धन्यवाद! 🙏
*${cleanShop}*`
      ).trim();
    }

    if (language === 'ENGLISH') {
      return (
`Dear *${partyName}*,

Greetings from *${cleanShop}*!

Here is your monthly Statement of Account:
🔹 *Total Outstanding Balance:* ₹${formattedAmt}
${upiBlock}
📄 Please find your detailed itemized ledger statement attached.
Kindly arrange for payment at your earliest convenience.

Thank you for your valued business! 🙏
*${cleanShop}*`
      ).trim();
    }

    // Default: MARATHI
    return (
`नमस्कार *${partyName}* जी,

*${cleanShop}* कडून आपले चालू महिन्याचे खाते विवरण (Monthly Statement):

🔹 *एकूण देय बाकी (Outstanding Balance):* ₹${formattedAmt}
${upiBlock}
📄 आपले तपशीलवार खाते लेजर PDF सोबत जोडले आहे.
कृपया चालू महिन्याच्या सुरुवातीला देय रकमेचा भरणा करून सहकार्य करावे.

मनापासून धन्यवाद! 🙏
*${cleanShop}*`
    ).trim();
  }

  /**
   * Dispatch monthly statements to all qualifying debtors
   */
  async dispatchMonthlyStatements({ minBalance = 500, language = 'MARATHI', dryRun = false, companyId, fyId, sendPdf = true } = {}) {
    const summary = await this.getMonthlyDebtors({ minBalance, companyId, fyId });
    const validDebtors = summary.debtors.filter(d => d.hasValidPhone);

    if (dryRun) {
      return {
        dryRun: true,
        summary: {
          totalDebtors: summary.totalDebtors,
          eligibleWithPhone: validDebtors.length,
          totalOutstanding: summary.totalOutstanding,
          shopName: summary.shopName,
          upiId: summary.upiId
        },
        previewSample: validDebtors.slice(0, 5).map(d => ({
          ...d,
          messagePreview: this.buildStatementMessage({
            partyName: d.partyName,
            shopName: summary.shopName,
            balance: d.balance,
            upiLink: d.upiLink,
            upiId: summary.upiId,
            language
          })
        }))
      };
    }

    let enqueuedCount = 0;
    const errors = [];

    for (const debtor of validDebtors) {
      try {
        const textMessage = this.buildStatementMessage({
          partyName: debtor.partyName,
          shopName: summary.shopName,
          balance: debtor.balance,
          upiLink: debtor.upiLink,
          upiId: summary.upiId,
          language
        });

        // Let's generate PDF statement if requested
        let pdfAttachmentPath = null;
        if (sendPdf && pdfService?.generatePartyLedgerPdf) {
          try {
            // Find ledger vouchers for this party in the target FY
            const whereClause = {
              OR: [
                { accountCode: debtor.accountCode },
                { partyName: debtor.partyName }
              ]
            };
            if (summary.financialYearId) {
              whereClause.financialYearId = summary.financialYearId;
            }

            const rawVchs = await prisma.voucher.findMany({
              where: whereClause,
              orderBy: { date: 'asc' },
              take: 100
            });

            const ledgerRows = rawVchs.map(v => ({
              date: v.date,
              vchNo: v.vchNo,
              vchType: v.vchType,
              debit: ['SALES', 'SALE', 'DEBIT_NOTE'].includes(String(v.vchType).toUpperCase()) ? v.totalAmt : 0,
              credit: ['RECEIPT', 'PAYMENT', 'CREDIT_NOTE', 'PURCHASE'].includes(String(v.vchType).toUpperCase()) ? v.totalAmt : 0,
              balance: 0,
              narration: v.narration || ''
            }));

            const totals = {
              totalDebit: ledgerRows.reduce((acc, r) => acc + (r.debit || 0), 0),
              totalCredit: ledgerRows.reduce((acc, r) => acc + (r.credit || 0), 0),
              closingBalance: debtor.balance
            };

            const pdfResult = await pdfService.generatePartyLedgerPdf(
              debtor.partyName,
              debtor.cleanPhone,
              debtor.address,
              ledgerRows,
              totals
            );

            if (pdfResult && pdfResult.filePath) {
              pdfAttachmentPath = pdfResult.filePath;
            }
          } catch (pdfErr) {
            console.warn(`[MonthlyLedger] PDF generation skipped for ${debtor.partyName}:`, pdfErr.message);
          }
        }

        // Enqueue into Anti-Ban WhatsApp Queue
        await prisma.scheduledMessage.create({
          data: {
            mobileNo: debtor.cleanPhone,
            message: textMessage,
            mediaPath: pdfAttachmentPath || null,
            mediaType: pdfAttachmentPath ? 'DOCUMENT' : null,
            docType: 'MONTHLY_LEDGER',
            partyName: debtor.partyName,
            status: 'PENDING',
            scheduledTime: new Date()
          }
        });

        enqueuedCount++;
      } catch (err) {
        errors.push({ partyName: debtor.partyName, error: err.message });
      }
    }

    // Kick off worker asynchronously with human jitter
    whatsappService.processScheduledMessages().catch(err => {
      console.error('[MonthlyLedger] Queue dispatch trigger error:', err);
    });

    return {
      success: true,
      enqueuedCount,
      totalEligible: validDebtors.length,
      totalOutstanding: summary.totalOutstanding,
      errorsCount: errors.length,
      errors: errors.slice(0, 5)
    };
  }
}

module.exports = new MonthlyLedgerService();
