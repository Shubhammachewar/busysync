/**
 * Busy Message Re-formatting & Customization Engine
 * 
 * Intercepts incoming messages pushed from Busy Accounting Software,
 * extracts billing entities (Customer, Village, Vch No, Date, Amounts, Balances, Payment Receipts),
 * and reformats them into fully customizable templates (Marathi, Bilingual, English, Custom)
 * with smart Paid-in-Full suppression (omits outstanding & UPI when paid in full)
 * and digital customer passbook magic links.
 */

let passbookService = null;
try {
  passbookService = require('../services/passbookService');
} catch  {
  try {
    passbookService = require(require('path').join(__dirname, '..', 'services', 'passbookService'));
  } catch  {}
}

const spintaxAi = require('./spintaxAi');

function cleanValue(val) {
  if (!val) return '';
  return String(val).replace(/[*_~`]/g, '').trim();
}

/**
 * Detects document classification from the LAST LINE of the message
 * Explicit keyword mapping requested by user:
 * - SALE RETURN / SALES RETURN / CREDIT NOTE => SALE_RETURN
 * - PURCHASE => PURCHASE
 * - PAYMENT => PAYMENT
 * - RECEIPT => RECEIPT
 * - SALE / SALES => INVOICE
 */
function detectDocTypeFromLastLine(rawText) {
  if (!rawText || typeof rawText !== 'string') return null;
  const nonBlankLines = rawText
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean);

  if (nonBlankLines.length === 0) return null;

  // Inspect the last 2 non-blank candidate lines (primarily last, fallback to 2nd-last if trailing wrapper)
  const candidateLines = nonBlankLines.slice(-2).reverse();

  for (const line of candidateLines) {
    // Strip decorative formatting symbols (*, _, ^, ~, #, <, >, [, ], quotes, colons, etc.)
    const clean = line
      .replace(/[*_#^~<>[\](),.:;\-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toUpperCase();

    if (!clean) continue;

    // 1. SALE RETURN (must precede SALE check)
    if (
      clean.includes('SALE RETURN') ||
      clean.includes('SALES RETURN') ||
      clean.includes('CREDIT NOTE') ||
      clean.includes('विक्री परत') ||
      clean.includes('सेल रिटर्न')
    ) {
      return 'SALE_RETURN';
    }

    // 2. PURCHASE
    if (
      clean.includes('PURCHASE') ||
      clean.includes('खरेदी') ||
      /\bPURC\b/.test(clean) ||
      /\bPB\b/.test(clean)
    ) {
      return 'PURCHASE';
    }

    // 3. PAYMENT
    if (
      clean.includes('PAYMENT') ||
      clean.includes('नावे पावती') ||
      clean.includes('पेमेंट') ||
      /\bPMT\b/.test(clean)
    ) {
      return 'PAYMENT';
    }

    // 4. RECEIPT
    if (
      clean.includes('RECEIPT') ||
      clean.includes('जमा पावती') ||
      clean.includes('पावती') ||
      /\bRCPT\b/.test(clean)
    ) {
      return 'RECEIPT';
    }

    // 5. SALE => INVOICE
    if (/\b(?:SALE|SALES|INVOICE|सेल|विक्री)\b/.test(clean)) {
      return 'INVOICE';
    }
  }

  return null;
}

/**
 * Universal Parser for Busy Accounting Messages
 * Detects INVOICE, RECEIPT, PAYMENT, PURCHASE, SALE_RETURN, or REMINDER
 */
function parseBusyMessage(rawText, options = {}) {
  if (!rawText || typeof rawText !== 'string') return null;

  const data = {
    docType: 'INVOICE', // 'INVOICE' | 'RECEIPT' | 'PAYMENT' | 'PURCHASE' | 'SALE_RETURN' | 'REMINDER'
    customerName: '',
    village: '',
    mobileNo: '',
    voucherNo: '',
    date: '',
    dueDate: '',
    amount: '',
    cash: '',
    credit: '',
    outstanding: '',
    paymentMode: 'Cash',
    refBillNo: '',
    refBillDate: '',
    refBillAmount: '',
    isPaidFull: false,
    rawText: rawText
  };

  const lines = rawText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const lowerRaw = rawText.toLowerCase();

  // 1. Check explicit Hint from URL/Request parameters if provided
  const explicitHint = String(options.docTypeHint || options.docType || options.vchType || options.type || '').trim().toLowerCase();
  const rawAttachmentName = String(options.attachmentPath || options.filename || '').trim();
  const attachmentName = rawAttachmentName.toLowerCase();

  // 1b. Check Last Line of Message for explicit Category Markers (User's New Method)
  // SALE = INVOICE | PURCHASE = PURCHASE | PAYMENT = PAYMENT | SALE RETURN = SALE_RETURN | RECEIPT = RECEIPT
  const lastLineDocType = detectDocTypeFromLastLine(rawText);

  let detectionSource = 'Default Fallback (Invoice)';

  if (explicitHint && !explicitHint.includes('<$') && !explicitHint.includes('vch_type')) {
    if (explicitHint.includes('purchase return') || explicitHint.includes('debit note') || explicitHint === 'pr' || explicitHint === 'dn') {
      data.docType = 'SALE_RETURN';
      detectionSource = `Param: ${explicitHint}`;
    } else if (explicitHint.includes('sale return') || explicitHint.includes('sales return') || explicitHint === 'sr' || explicitHint === 'cn' || explicitHint.includes('credit note')) {
      data.docType = 'SALE_RETURN';
      detectionSource = `Param: ${explicitHint}`;
    } else if (explicitHint.includes('receipt') || explicitHint.includes('rcpt') || explicitHint.includes('जमा') || explicitHint === 'rv') {
      data.docType = 'RECEIPT';
      detectionSource = `Param: ${explicitHint}`;
    } else if (explicitHint.includes('payment') || explicitHint.includes('pmt') || explicitHint.includes('नावे') || explicitHint === 'pv') {
      data.docType = 'PAYMENT';
      detectionSource = `Param: ${explicitHint}`;
    } else if (explicitHint.includes('reminder') || explicitHint.includes('due') || explicitHint.includes('स्मरण')) {
      data.docType = 'REMINDER';
      detectionSource = `Param: ${explicitHint}`;
    } else if (explicitHint.includes('purchase') || explicitHint.includes('purc') || explicitHint.includes('खरेदी') || explicitHint === 'pb' || explicitHint === 'prc') {
      data.docType = 'PURCHASE';
      detectionSource = `Param: ${explicitHint}`;
    } else if (explicitHint.includes('invoice') || explicitHint.includes('sale') || explicitHint.includes('bill') || explicitHint.includes('बिक्री')) {
      data.docType = 'INVOICE';
      detectionSource = `Param: ${explicitHint}`;
    }
  } else if (lastLineDocType) {
    // Explicit last line categorization takes top priority
    data.docType = lastLineDocType;
    detectionSource = `Last Line: ${lastLineDocType}`;
  }

  // 2. Extract Voucher / Invoice / Receipt / Payment / Purchase No first so prefix heuristics can run
  const vchMatch = rawText.match(/(?:Vch\s*No\.?|Vch\s*Number|Invoice\s*No\.?|Bill\s*No\.?|Rcpt\s*No\.?|Receipt\s*No\.?|Pmt\s*No\.?|Payment\s*No\.?|Purc\s*No\.?|Purchase\s*No\.?|Pur\s*No\.?|PB\s*No\.?|SR\s*No\.?|पावती\s*क्र\.?|पावती\s*नं\.?|पावती\s*क्रमांक|खरेदी\s*बिल\s*क्र\.?|खरेदी\s*पावती\s*क्र\.?|खरेदी\s*नं\.?|बिल\s*क्र\.?|बिल\s*नं\.?)\s*[:=]\s*\*?([A-Za-z0-9\/-]+)\*?/i);
  if (vchMatch && vchMatch[1]) {
    data.voucherNo = cleanValue(vchMatch[1]);
  } else if (rawAttachmentName) {
    const fnFullMatch = rawAttachmentName.match(/(?:Purc|Sale|Rcpt|Pmt|POS|INV|BILL)[-_](.+?)(?:-\d{5,8})?(?:\.[a-zA-Z0-9]+)?$/i);
    if (fnFullMatch && fnFullMatch[1]) {
      data.voucherNo = fnFullMatch[1].trim();
    }
  }

  // 3. Auto-Detect Document Type if not explicitly resolved by hint or last line
  if (!explicitHint && !lastLineDocType) {
    // Explicit sales invoice wording safeguard: If message contains sales invoice phrases, do not mistake for purchase
    const hasSalesInvoicePhrase = lowerRaw.includes('sales invoice') || lowerRaw.includes('sales bill') || lowerRaw.includes('सेल बिल') || lowerRaw.includes('विक्री बिल') || lowerRaw.includes('sales invoice has been delivered');

    // A) Check Sale Return Markers
    const isSaleReturn = lowerRaw.includes('sale return') || lowerRaw.includes('sales return') || lowerRaw.includes('credit note') || lowerRaw.includes('माल परत') || lowerRaw.includes('विक्री परत') || (data.voucherNo && /^(?:SR|CN|CRN)[0-9\/-]/i.test(data.voucherNo));

    // B) Check Purchase Bill Markers FIRST so inward purchases with "received from" or "payment mode" aren't hijacked
    const isPurchase = !hasSalesInvoicePhrase && (
      lowerRaw.includes('purchase invoice') ||
      lowerRaw.includes('purchase bill') ||
      lowerRaw.includes('purchase voucher') ||
      lowerRaw.includes('purchase inward') ||
      lowerRaw.includes('खरेदी बिल') ||
      lowerRaw.includes('खरेदी पावती') ||
      lowerRaw.includes('खरेदी नोंद') ||
      lowerRaw.includes('माल खरेदी') ||
      lowerRaw.includes('purc no') ||
      lowerRaw.includes('purc. no') ||
      lowerRaw.includes('pur no') ||
      lowerRaw.includes('pur. no') ||
      lowerRaw.includes('pb no') ||
      lowerRaw.includes('pb. no') ||
      /\bvch(?:\s*type)?\s*[:=]\s*purchase/i.test(rawText) ||
      (data.voucherNo && /^(?:PUR|PURC|PB|PRC)[0-9\/-]/i.test(data.voucherNo)) ||
      attachmentName.includes('purchase') ||
      attachmentName.includes('purc')
    ) && !lowerRaw.includes('खरेदी केल्याबद्दल') && !lowerRaw.includes('shopping at');

    // C) Check Receipt Markers (जमा पावती / Received with thanks)
    const isReceipt = !isPurchase && !isSaleReturn && (
      lowerRaw.includes('receipt') ||
      lowerRaw.includes('rcpt') ||
      lowerRaw.includes('received with thanks') ||
      lowerRaw.includes('recd with thanks') ||
      lowerRaw.includes('recd from') ||
      lowerRaw.includes('received from') ||
      lowerRaw.includes('received your payment') ||
      lowerRaw.includes('received payment') ||
      lowerRaw.includes('we are received') ||
      lowerRaw.includes('जमा पावती') ||
      lowerRaw.includes('पावती क्र') ||
      lowerRaw.includes('पावती नं') ||
      lowerRaw.includes('पावती नंबर') ||
      lowerRaw.includes('पावती क्रमांक') ||
      lowerRaw.includes('जमा रक्कम') ||
      lowerRaw.includes('खात्यावर जमा') ||
      lowerRaw.includes('जमा केली') ||
      lowerRaw.includes('payment received') ||
      lowerRaw.includes('recd amt') ||
      lowerRaw.includes('received amount') ||
      /\bvch(?:\s*type)?\s*[:=]\s*receipt/i.test(rawText) ||
      (data.voucherNo && /^(?:RCP|REC|RCT|RV)[0-9\/-]/i.test(data.voucherNo)) ||
      attachmentName.includes('receipt') ||
      attachmentName.includes('rcpt')
    );

    // D) Check Payment Voucher Markers (नावे पावती / Payment made to vendor / supplier)
    const isPayment = !isPurchase && !isSaleReturn && !hasSalesInvoicePhrase && !lowerRaw.includes('invoice details') && (
      lowerRaw.includes('paid with thanks') ||
      lowerRaw.includes('paid to') ||
      lowerRaw.includes('payment voucher') ||
      lowerRaw.includes('payment made') ||
      lowerRaw.includes('नावे पावती') ||
      lowerRaw.includes('पेमेंट व्हाउचर') ||
      lowerRaw.includes('पेमेंट केले') ||
      lowerRaw.includes('पेमेंट पावती') ||
      lowerRaw.includes('रक्कम नावे') ||
      lowerRaw.includes('नावे रक्कम') ||
      lowerRaw.includes('दिलेली रक्कम') ||
      lowerRaw.includes('pmt no') ||
      lowerRaw.includes('pmt#') ||
      lowerRaw.includes('payment no') ||
      /\bvch(?:\s*type)?\s*[:=]\s*payment/i.test(rawText) ||
      (data.voucherNo && /^(?:PMT|PAY|PV)[0-9\/-]/i.test(data.voucherNo)) ||
      attachmentName.includes('payment') ||
      attachmentName.includes('pmt') ||
      (lowerRaw.includes('payment') && !lowerRaw.includes('payment promise') && !lowerRaw.includes('invoice') && !lowerRaw.includes('bill') && !lowerRaw.includes('reminder') && !lowerRaw.includes('received') && !lowerRaw.includes('due') && !lowerRaw.includes('receipt'))
    );

    // E) Check Payment Reminder Markers (स्मरणपत्र)
    const isReminder = !isPurchase && !isSaleReturn && (
      lowerRaw.includes('reminder') ||
      lowerRaw.includes('payment due') ||
      lowerRaw.includes('स्मरणपत्र') ||
      attachmentName.includes('reminder') ||
      (lowerRaw.includes('outstanding') && !lowerRaw.includes('invoice') && !lowerRaw.includes('vch no') && !lowerRaw.includes('sales') && !lowerRaw.includes('bill'))
    );

    if (isSaleReturn) {
      data.docType = 'SALE_RETURN';
      detectionSource = 'Keyword: Sale Return';
    } else if (isPurchase) {
      data.docType = 'PURCHASE';
      detectionSource = 'Keyword: Purchase / खरेदी';
    } else if (isReceipt) {
      data.docType = 'RECEIPT';
      detectionSource = 'Keyword: Receipt / जमा';
    } else if (isPayment) {
      data.docType = 'PAYMENT';
      detectionSource = 'Keyword: Payment / नावे';
    } else if (isReminder) {
      data.docType = 'REMINDER';
      detectionSource = 'Keyword: Reminder / स्मरणपत्र';
    } else {
      data.docType = 'INVOICE';
      detectionSource = 'Fallback: Default Invoice';
    }
  }

  data.detectionSource = detectionSource;

  // 4. Customer / Party / Supplier Name
  const nameMatch = rawText.match(/(?:Hello|Dear|M\/s|Customer|Supplier|Vendor|To|Received with thanks from|Paid with thanks to|Paid to|Purchased from|Purchase\s+(?:Invoice|Bill)\s+(?:received\s+from|from)?|Received from|श्री|प्रति|पुरवठादार|विक्रेता)\s*[:=-]?\s*\*?([^*,\n\r]+?)\*?(?:,|$|\n)/i);
  if (nameMatch && nameMatch[1]) {
    data.customerName = cleanValue(nameMatch[1]);
  } else if (lines.length > 0) {
    const firstLine = lines[0].replace(/^(?:Hello|Dear|M\/s|Customer|Supplier|Vendor|To|Received with thanks from|Paid with thanks to|Paid to|Purchased from|Purchase\s+(?:Invoice|Bill)\s+(?:received\s+from|from)?|Received from)\s*[:=-]?\s*/i, '');
    data.customerName = cleanValue(firstLine);
  }

  // 5. Village / City (heuristic: line 2 if line 3 is phone number)
  for (let i = 0; i < Math.min(lines.length - 1, 4); i++) {
    const nextLineClean = lines[i + 1].replace(/[^0-9]/g, '');
    if (nextLineClean.length === 10 || nextLineClean.length === 12) {
      const candidateVillage = cleanValue(lines[i]);
      if (
        candidateVillage &&
        candidateVillage.toLowerCase() !== data.customerName.toLowerCase() &&
        !candidateVillage.toLowerCase().includes('hello') &&
        !candidateVillage.toLowerCase().includes('thank') &&
        !candidateVillage.toLowerCase().includes('invoice') &&
        !candidateVillage.toLowerCase().includes('receipt')
      ) {
        data.village = candidateVillage;
        break;
      }
    }
  }

  // 6. Mobile Number
  const mobileMatch = rawText.match(/(?:(?:\+?91[\s-]?)?([6-9][0-9]{9}))/);
  if (mobileMatch && mobileMatch[1]) {
    data.mobileNo = mobileMatch[1];
  }

  // 7. Voucher / Invoice / Bill Date (excluding Payment Promise Date & Ref Bill Date)
  let dateMatch = null;
  if (data.docType === 'RECEIPT' || data.docType === 'PAYMENT') {
    dateMatch = rawText.match(/(?:^|[\r\n])\s*(?:Receipt\s*Date|Payment\s*Date|Vch\s*Date|Date|Dt\.?|तारीख)\s*[:=]\s*\*?([0-9]{1,2}[-\/.][0-9]{1,2}[-\/.][0-9]{2,4}|<[^>]+>)\*?/i);
    const nonBillDate = rawText.match(/(?:^|[\r\n])\s*(?<!Bill\s*)(?<!Ref\s*)(?:Receipt\s*Date|Payment\s*Date|Vch\s*Date|Date)\s*[:=]\s*\*?([0-9]{1,2}[-\/.][0-9]{1,2}[-\/.][0-9]{2,4})/i);
    if (nonBillDate) {
      dateMatch = nonBillDate;
    }
  } else {
    dateMatch = rawText.match(/(?:^|[\r\n])\s*(?:Invoice\s*Date|Bill\s*Date|Vch\s*Date|Date|Dt\.?|तारीख)\s*[:=]\s*\*?([0-9]{1,2}[-\/.][0-9]{1,2}[-\/.][0-9]{2,4}|<[^>]+>)\*?/i);
  }
  if (dateMatch && dateMatch[1]) {
    data.date = cleanValue(dateMatch[1]);
  }

  // 7b. Payment Promise Date / Due Date
  const dueDateMatch = rawText.match(/(?:Payment\s*Promise\s*Date|Promise\s*Date|Due\s*Date|देय\s*तारीख)\s*[:=]\s*\*?([0-9]{1,2}[-\/.][0-9]{1,2}[-\/.][0-9]{2,4}|<[^>]+>)\*?/i);
  if (dueDateMatch && dueDateMatch[1]) {
    data.dueDate = cleanValue(dueDateMatch[1]);
  }

  // 8. Total Amount / Received Amount / Paid Amount
  let amtMatch = null;
  if (data.docType === 'RECEIPT') {
    amtMatch = rawText.match(/(?:Received\s*Amount|Recd\s*Amt|जमा\s*रक्कम)\s*[:=]?\s*\*?([0-9,]+(?:\.[0-9]{2})?|<[^>]+>)\*?/i);
    if (!amtMatch) {
      amtMatch = rawText.match(/(?:^|[\r\n])\s*(?<!Bill\s*)(?<!Ref\s*)Amount\s*[:=]?\s*\*?([0-9,]+(?:\.[0-9]{2})?|<[^>]+>)\*?/i);
    }
  } else if (data.docType === 'PAYMENT') {
    amtMatch = rawText.match(/(?:Paid\s*Amount|Paid\s*Amt|दिलेली\s*रक्कम)\s*[:=]?\s*\*?([0-9,]+(?:\.[0-9]{2})?|<[^>]+>)\*?/i);
    if (!amtMatch) {
      amtMatch = rawText.match(/(?:^|[\r\n])\s*(?<!Bill\s*)(?<!Ref\s*)Amount\s*[:=]?\s*\*?([0-9,]+(?:\.[0-9]{2})?|<[^>]+>)\*?/i);
    }
  }
  if (!amtMatch) {
    amtMatch = rawText.match(/(?:Amount|Total\s*Amount|Bill\s*Amount|Net\s*Amount|Received\s*Amount|Recd\s*Amt|Paid\s*Amount|Paid\s*Amt|Sum\s*of\s*Rs\.?|एकूण\s*रक्कम|जमा\s*रक्कम|दिलेली\s*रक्कम|रक्कम)\s*[:=]?\s*\*?([0-9,]+(?:\.[0-9]{2})?|<[^>]+>)\*?/i);
  }
  if (amtMatch && amtMatch[1]) {
    data.amount = cleanValue(amtMatch[1]);
  }

  // 9. Cash Settlement
  const cashMatch = rawText.match(/(?:Cash|रोख)\s*[:=]\s*\*?([0-9,]+(?:\.[0-9]{2})?)\*?/i);
  if (cashMatch && cashMatch[1]) {
    data.cash = cleanValue(cashMatch[1]);
  }

  // 10. Credit / Udhaari
  const creditMatch = rawText.match(/(?:Credit|उधारी)\s*[:=]\s*\*?([0-9,]+(?:\.[0-9]{2})?)\*?/i);
  if (creditMatch && creditMatch[1]) {
    data.credit = cleanValue(creditMatch[1]);
  }

  // 11. Outstanding Balance
  const outMatch = rawText.match(/(?:Outstanding|Current\s*Bal(?:ance)?|Bal(?:ance)?|Total\s*Balance|Due\s*Amount|बाकी\s*रक्कम|एकूण\s*बाकी)\s*[:=]\s*\*?([0-9,]+(?:\.[0-9]{1,2})?|\*+)?(?:\s*(?:Cr|Dr)\.?)?\*?/i);
  if (outMatch && outMatch[1]) {
    const rawOut = cleanValue(outMatch[1]);
    if (rawOut && !rawOut.includes('*') && parseFloat(rawOut.replace(/,/g, '')) > 0) {
      data.outstanding = rawOut;
    } else {
      data.outstanding = '';
    }
  }

  // 12. Payment Mode
  const modeMatch = rawText.match(/(?:Mode|Payment\s*Mode|By|पेमेंट\s*प्रकार)\s*[:=.]*\s*([^\r\n,]+)/i);
  if (modeMatch && modeMatch[1]) {
    data.paymentMode = cleanValue(modeMatch[1]);
  }

  // 12b. Instrument Type, Inst No, and Narration
  const instTypeMatch = rawText.match(/(?:Instrument\s*Type|Inst\s*Type|Pay\s*Mode|Trans\s*Type|Transaction\s*Type)\s*[:=.]*\s*([^\r\n,]+)/i);
  if (instTypeMatch && instTypeMatch[1]) {
    data.instType = cleanValue(instTypeMatch[1]);
    if (!data.paymentMode) data.paymentMode = data.instType;
  }
  if (!data.instType && data.paymentMode) {
    data.instType = data.paymentMode;
  }

  const instNoMatch = rawText.match(/(?:Instrument\s*No\.?|Inst\s*No\.?|Cheque\s*No\.?|UTR\s*(?:No\.?)?|(?:Reference|Ref)\s*(?:No\.?|Number)?)\s*[:=.]*\s*([^\r\n]+)/i);
  if (instNoMatch && instNoMatch[1]) {
    data.instNo = cleanValue(instNoMatch[1]);
    data.refNo = data.instNo;
  }

  // Capture Long Narration first (more specific), fall back to Short Narration / Narration / Remark
  const longNarrMatch = rawText.match(/(?:Long\s*Narration|Narration2|LongNarr)\s*[:=.]*\s*([^\r\n]+)/i);
  if (longNarrMatch && longNarrMatch[1]) {
    data.longNarration = cleanValue(longNarrMatch[1]);
  }
  const shortNarrMatch = rawText.match(/(?:Short\s*Narration|Narration1|ShortNarr)\s*[:=.]*\s*([^\r\n]+)/i);
  if (shortNarrMatch && shortNarrMatch[1]) {
    data.shortNarr = cleanValue(shortNarrMatch[1]);
    data.shortNarration = data.shortNarr;
  }
  const narrMatch = rawText.match(/(?:Narration|Note|Remarks?|तपशील|शेरा)\s*[:=.]*\s*([^\r\n]+)/i);
  if (narrMatch && narrMatch[1]) {
    data.narration = cleanValue(narrMatch[1]);
    if (!data.longNarration) data.longNarration = data.narration;
    if (!data.shortNarration) data.shortNarration = data.narration;
  }

  // 12c. Reference Bill Details (Bill No, Bill Date, Bill Amount)
  const refBillNoMatch = rawText.match(/(?:Ref(?:erence)?\s*Bill\s*(?:No\.?|Number)|Against\s*Bill\s*(?:No\.?)?|Bill\s*Ref\.?|संदर्भ\s*बिल\s*(?:क्र\.?|नं\.?))\s*[:=]?\s*\*?([A-Za-z0-9\/-]+)\*?/i);
  if (refBillNoMatch && refBillNoMatch[1]) {
    data.refBillNo = cleanValue(refBillNoMatch[1]);
  }
  const refBillDateMatch = rawText.match(/(?:Ref(?:erence)?\s*Bill\s*Date|Bill\s*Date|बिल\s*तारीख)\s*[:=]\s*\*?([0-9]{1,2}[-\/.][0-9]{1,2}[-\/.][0-9]{2,4})\*?/i);
  if (refBillDateMatch && refBillDateMatch[1] && data.refBillNo) {
    data.refBillDate = cleanValue(refBillDateMatch[1]);
  }
  const refBillAmtMatch = rawText.match(/(?:Ref(?:erence)?\s*Bill\s*(?:Amount|Amt)|Bill\s*(?:Amount|Amt)|संदर्भ\s*बिल\s*रक्कम)\s*[:=]?\s*[₹]?\s*\*?([0-9,]+(?:\.[0-9]{1,2})?)\*?/i);
  if (refBillAmtMatch && refBillAmtMatch[1]) {
    data.refBillAmount = cleanValue(refBillAmtMatch[1]);
  }

  // 13. Smart Paid-in-Full Determination:
  // For receipts: If payment receipt, it represents money received. If remaining balance is empty/0, marked paid in full.
  const numAmt = parseFloat(String(data.amount || '0').replace(/,/g, '')) || 0;
  const numCash = parseFloat(String(data.cash || '0').replace(/,/g, '')) || 0;
  const numCredit = parseFloat(String(data.credit || '0').replace(/,/g, '')) || 0;
  const numOut = parseFloat(String(data.outstanding || '0').replace(/,/g, '')) || 0;

  if (data.docType === 'RECEIPT') {
    data.isPaidFull = numOut <= 0;
  } else if (data.docType === 'PAYMENT') {
    data.isPaidFull = true;
  } else {
    const isCashComplete = numAmt > 0 && numCash >= numAmt;
    const hasNoCredit = numCredit <= 0;
    const hasNoPriorDue = numOut <= 0;
    data.isPaidFull = (isCashComplete && hasNoPriorDue) || (hasNoCredit && hasNoPriorDue);
    if (!data.cash && isCashComplete) {
      data.cash = data.amount;
    }
  }

  // Check valid invoice / voucher markers
  const hasMarkers = Boolean(
    data.voucherNo || 
    (data.amount && data.customerName) || 
    lowerRaw.includes('sales invoice') || 
    lowerRaw.includes('settlement details') ||
    lowerRaw.includes('receipt') ||
    lowerRaw.includes('rcpt') ||
    lowerRaw.includes('reminder') ||
    lowerRaw.includes('payment') ||
    lowerRaw.includes('paid') ||
    lowerRaw.includes('purchase') ||
    lowerRaw.includes('purc') ||
    lowerRaw.includes('खरेदी') ||
    lowerRaw.includes('पावती') ||
    lowerRaw.includes('जमा')
  );

  if (!hasMarkers) {
    return null;
  }

  return data;
}

// Backward-compatible alias
function parseBusyInvoice(rawText, options = {}) {
  return parseBusyMessage(rawText, options);
}

function generateUpiLink(upiId, shopName, amount) {
  if (!upiId || typeof upiId !== 'string') return '';
  const cleanUpi = upiId.trim();
  if (!cleanUpi.includes('@')) return '';

  const cleanName = encodeURIComponent((shopName || 'Merchant').replace(/[^\w\s]/g, '').trim() || 'Merchant');
  let numAmt = 0;
  if (amount) {
    numAmt = parseFloat(String(amount).replace(/,/g, '')) || 0;
  }

  // mode=02 indicates merchant static QR mode to help bypass third-party link restrictions
  const extraParams = '&mode=02';
  if (numAmt > 0) {
    return `upi://pay?pa=${cleanUpi}&pn=${cleanName}&am=${numAmt.toFixed(2)}&cu=INR${extraParams}`;
  }
  return `upi://pay?pa=${cleanUpi}&pn=${cleanName}&cu=INR${extraParams}`;
}

// Preset Templates Library
const PRESET_TEMPLATES = {
  // 🧾 Sales Invoice Presets
  INVOICE: {
    BUSY_EXACT: `Dear *{{customerName}}*,

*Thank you for choosing us !*


*We are pleased to inform you that your sales invoice has been delivered.*

Invoice Details:
Vch No.: *{{voucherNo}}*
Date: *{{date}}*
Amount: *{{amount}}*
Payment Promise Date :*{{dueDate}}*
{{creditSection}}{{outstandingSection}}
{{upiSection}}*We appreciate your business and look forward to serving you again.*

Warm regards,
_*{{shopName}}*_
_*{{tagline}}*_
SALE`,

    MARATHI: `नमस्कार *{{customerName}} जी*{{villageWithParen}} 🙏
*{{shopName}}* मध्ये खरेदी केल्याबद्दल मनःपूर्वक धन्यवाद!

🧾 *आपले खरेदी बिल तपशील:*
━━━━━━━━━━━━━━━━━━
🔹 *बिल क्र.*   : {{voucherNo}}
🔹 *तारीख*     : {{date}}
🔹 *एकूण रक्कम* : ₹{{amount}}
🔹 *जमा (Cash)*: ₹{{cash}}
{{creditSection}}{{outstandingSection}}{{dueDateSection}}━━━━━━━━━━━━━━━━━━
{{upiSection}}🌱 *{{shopName}}*
📞 मो. {{phone}}
_*{{tagline}}*_`,

    BILINGUAL: `नमस्कार / Dear *{{customerName}}*{{villageWithParen}} 🙏
Thank you for shopping at *{{shopName}}*!

🧾 *Invoice Summary / बिल तपशील:*
━━━━━━━━━━━━━━━━━━
🔹 *Bill No / बिल क्र.* : {{voucherNo}}
🔹 *Date / तारीख*       : {{date}}
🔹 *Total / एकूण रक्कम* : ₹{{amount}}
🔹 *Paid / जमा*        : ₹{{cash}}
{{creditSection}}{{outstandingSection}}{{dueDateSection}}━━━━━━━━━━━━━━━━━━
{{upiSection}}🌱 *{{shopName}}*
📞 {{phone}}
_*{{tagline}}*_`,

    ENGLISH: `Dear *{{customerName}}*{{villageWithParen}},

Thank you very much for your purchase at *{{shopName}}*!

🧾 *Sales Invoice Details:*
━━━━━━━━━━━━━━━━━━
• *Invoice No* : {{voucherNo}}
• *Date*       : {{date}}
• *Bill Amount*: ₹{{amount}}
• *Cash Paid*  : ₹{{cash}}
{{creditSection}}{{outstandingSection}}{{dueDateSection}}━━━━━━━━━━━━━━━━━━
{{upiSection}}Best Regards,
*{{shopName}}*
📞 {{phone}}
_*{{tagline}}*_`
  },

  // 💵 Payment Receipt Presets (जमा पावती)
  RECEIPT: {
    BUSY_EXACT: `Dear *{{customerName}}*,

*Thank you for choosing us !*


*We are pleased to inform you that your payment receipt has been generated.*

Receipt Details:
Vch No.: *{{voucherNo}}*
Date: *{{date}}*
Amount: *{{amount}}*
Payment Mode: *{{paymentMode}}*
{{refBillSection}}{{reconciliationSection}}
{{passbookSection}}*We appreciate your prompt payment and valuable association.*

Warm regards,
_*{{shopName}}*_
_*{{tagline}}*_
RECEIPT`,

    MARATHI: `नमस्कार *{{customerName}} जी*{{villageWithParen}} 🙏
*{{shopName}}* कडून आपली जमा पावती:

💵 *पेमेंट पावती तपशील:*
━━━━━━━━━━━━━━━━━━
🔹 *पावती क्र.* : {{voucherNo}}
🔹 *तारीख*     : {{date}}
🔹 *जमा रक्कम* : ₹{{amount}}
🔹 *पेमेंट प्रकार*: {{paymentMode}}
{{refBillSection}}{{narrationSection}}━━━━━━━━━━━━━━━━━━
{{reconciliationSection}}━━━━━━━━━━━━━━━━━━
{{passbookSection}}वेळेवर पेमेंट केल्याबद्दल आपले मनःपूर्वक आभार! 🙏
🌱 *{{shopName}}*
📞 मो. {{phone}}`,

    BILINGUAL: `Dear *{{customerName}}*{{villageWithParen}} 🙏
Thank you for your payment at *{{shopName}}*.

💵 *Payment Receipt / पावती:*
━━━━━━━━━━━━━━━━━━
🔹 *Receipt No* : {{voucherNo}}
🔹 *Date / तारीख*: {{date}}
🔹 *Amount Paid*: ₹{{amount}}
🔹 *Mode / प्रकार*: {{paymentMode}}
{{refBillSection}}{{narrationSection}}━━━━━━━━━━━━━━━━━━
{{reconciliationSection}}━━━━━━━━━━━━━━━━━━
{{passbookSection}}Thank you for your timely payment!
🌱 *{{shopName}}* | 📞 {{phone}}`,

    ENGLISH: `Dear *{{customerName}}*{{villageWithParen}},

We have successfully received your payment at *{{shopName}}*.

💵 *Payment Receipt Details:*
━━━━━━━━━━━━━━━━━━
• *Receipt No*  : {{voucherNo}}
• *Date*        : {{date}}
• *Amount Recd* : ₹{{amount}}
• *Payment Mode*: {{paymentMode}}
{{refBillSection}}{{narrationSection}}━━━━━━━━━━━━━━━━━━
{{reconciliationSection}}━━━━━━━━━━━━━━━━━━
{{passbookSection}}Thank you for your prompt payment!
*{{shopName}}* | 📞 {{phone}}`
  },

  // 💸 Payment Voucher Presets (नावे पावती / पेमेंट केले - Paid to Vendor / Supplier)
  PAYMENT: {
    BUSY_EXACT: `Dear *{{supplierName}}*,

*Thank you for your valuable partnership !*


*We are pleased to inform you that your payment voucher has been processed.*

Payment Details:
Vch No.: *{{voucherNo}}*
Date: *{{date}}*
Amount: *{{amount}}*
Inst. Type: *{{instType}}*
Ref. No. : *{{instNo}}*
{{refBillSection}}{{bankDetailsSection}}{{narrationSection}}*Thank you for your continued cooperation.*

Warm regards,
_*{{shopName}}*_
_*{{tagline}}*_
PAYMENT`,

    MARATHI: `नमस्कार *{{supplierName}} जी*{{villageWithParen}} 🙏
*{{shopName}}* कडून आपले पेमेंट यशस्वीरित्या पाठवण्यात आले आहे:

💸 *पेमेंट तपशील (Payment Voucher):*
━━━━━━━━━━━━━━━━━━
🔹 *पावती क्र.* : {{voucherNo}}
🔹 *तारीख*     : {{date}}
🔹 *दिलेली रक्कम*: ₹{{amount}}
🔹 *पेमेंट प्रकार*: {{instType}}
🔹 *Ref. No.*   : {{instNo}}
{{refBillSection}}{{bankDetailsSection}}{{narrationSection}}━━━━━━━━━━━━━━━━━━
व्यवहाराबद्दल मनःपूर्वक धन्यवाद! 🙏
🌱 *{{shopName}}*
📞 मो. {{phone}}`,

    BILINGUAL: `Dear *{{supplierName}}*{{villageWithParen}} 🙏
Payment has been successfully processed from *{{shopName}}*.

💸 *Payment Voucher / पेमेंट तपशील:*
━━━━━━━━━━━━━━━━━━
🔹 *Voucher No* : {{voucherNo}}
🔹 *Date / तारीख*: {{date}}
🔹 *Amount Paid*: ₹{{amount}}
🔹 *Mode / प्रकार*: {{instType}}
🔹 *Ref. No.*   : {{instNo}}
{{refBillSection}}{{bankDetailsSection}}{{narrationSection}}━━━━━━━━━━━━━━━━━━
Thank you for your partnership!
🌱 *{{shopName}}* | 📞 {{phone}}`,

    ENGLISH: `Dear *{{supplierName}}*{{villageWithParen}},

We have processed a payment to your account from *{{shopName}}*.

💸 *Payment Voucher Details:*
━━━━━━━━━━━━━━━━━━
• *Payment No*  : {{voucherNo}}
• *Date*        : {{date}}
• *Amount Paid* : ₹{{amount}}
• *Inst. Type*  : {{instType}}
• *Ref. No.*    : {{instNo}}
{{refBillSection}}{{bankDetailsSection}}{{narrationSection}}━━━━━━━━━━━━━━━━━━
Thank you for your cooperation.
*{{shopName}}* | 📞 {{phone}}`
  },

  // ⏰ Payment Reminder Presets (उधारी स्मरणपत्र)
  REMINDER: {
    BUSY_EXACT: `Dear *{{customerName}}*,

*Gentle payment reminder from {{shopName}}.*


*We request you to kindly check your outstanding balance details below.*

Due Details:
Total Balance: *{{outstanding}}*
Date: *{{date}}*
Payment Promise Date :*{{dueDate}}*
{{upiSection}}*We appreciate your cooperation in clearing the pending amount.*

Warm regards,
_*{{shopName}}*_
_*{{tagline}}*_`,

    MARATHI: `नमस्कार *{{customerName}} जी*{{villageWithParen}} 🙏
*{{shopName}}* कडून नम्र स्मरणपत्र.

⏰ *आपल्या खात्यावरील उधारी बाकी तपशील:*
━━━━━━━━━━━━━━━━━━
🔹 *एकूण बाकी रक्कम*: ₹{{outstanding}}
🔹 *तारीख*          : {{date}}
━━━━━━━━━━━━━━━━━━
{{upiSection}}कृपया वरील बाकी रक्कम लवकराय लवकर जमा करून सहकार्य करावे ही विनंती.
काही अडचण असल्यास कृपया संपर्क साधावा.

🌱 *{{shopName}}*
📞 मो. {{phone}}`,

    BILINGUAL: `Dear *{{customerName}}*{{villageWithParen}} 🙏
Friendly payment reminder from *{{shopName}}*.

⏰ *Account Due Summary / उधारी तपशील:*
━━━━━━━━━━━━━━━━━━
🔹 *Total Due / बाकी रक्कम*: ₹{{outstanding}}
🔹 *Statement Date / तारीख* : {{date}}
━━━━━━━━━━━━━━━━━━
{{upiSection}}Kindly clear your pending balance at your earliest convenience.
Thank you for your cooperation!

🌱 *{{shopName}}* | 📞 {{phone}}`,

    ENGLISH: `Dear *{{customerName}}*{{villageWithParen}},

This is a gentle reminder regarding your outstanding balance with *{{shopName}}*.

⏰ *Outstanding Due Details:*
━━━━━━━━━━━━━━━━━━
• *Total Balance*: ₹{{outstanding}}
• *As of Date*   : {{date}}
━━━━━━━━━━━━━━━━━━
{{upiSection}}Please arrange to clear the pending amount at your earliest convenience.

Best Regards,
*{{shopName}}* | 📞 {{phone}}`
  },

  // 📦 Purchase Bill Presets (खरेदी बिल - Inward from Supplier / Vendor)
  PURCHASE: {
    BUSY_EXACT: `Dear *{{supplierName}}*,

*Thank you for your valuable partnership !*


*We are pleased to inform you that your purchase bill has been recorded.*

Purchase Details:
Vch No.: *{{voucherNo}}*
Date: *{{date}}*
Amount: *{{amount}}*
Payment Promise Date :*{{dueDate}}*
{{creditSection}}{{outstandingSection}}
*We value our association and look forward to continued cooperation.*

Warm regards,
_*{{shopName}}*_
_*{{tagline}}*_
PURCHASE`,

    MARATHI: `नमस्कार *{{customerName}} जी*{{villageWithParen}} 🙏
*{{shopName}}* कडून खरेदी बिल (Purchase Bill) नोंदणी तपशील:

📦 *खरेदी बिल तपशील (Purchase Inward):*
━━━━━━━━━━━━━━━━━━
🔹 *बिल क्र.*   : {{voucherNo}}
🔹 *तारीख*     : {{date}}
🔹 *एकूण रक्कम* : ₹{{amount}}
🔹 *दिलेली रक्कम*: ₹{{cash}}
{{creditSection}}{{outstandingSection}}{{dueDateSection}}━━━━━━━━━━━━━━━━━━
आमच्या दुकानाला दर्जेदार माल पुरवठा केल्याबद्दल मनःपूर्वक धन्यवाद! 🙏
🌱 *{{shopName}}*
📞 मो. {{phone}}
_*{{tagline}}*_`,

    BILINGUAL: `Dear *{{customerName}}*{{villageWithParen}} 🙏
Purchase Bill recorded at *{{shopName}}*.

📦 *Purchase Bill / खरेदी बिल तपशील:*
━━━━━━━━━━━━━━━━━━
🔹 *Bill No / बिल क्र.* : {{voucherNo}}
🔹 *Date / तारीख*       : {{date}}
🔹 *Total / एकूण रक्कम* : ₹{{amount}}
🔹 *Paid / दिलेली रक्कम*: ₹{{cash}}
{{creditSection}}{{outstandingSection}}{{dueDateSection}}━━━━━━━━━━━━━━━━━━
Thank you for your valuable supply & partnership!
🌱 *{{shopName}}* | 📞 {{phone}}
_*{{tagline}}*_`,

    ENGLISH: `Dear *{{customerName}}*{{villageWithParen}},

Purchase bill has been successfully recorded at *{{shopName}}*.

📦 *Purchase Bill Details:*
━━━━━━━━━━━━━━━━━━
• *Bill / Vch No*: {{voucherNo}}
• *Date*         : {{date}}
• *Total Amount* : ₹{{amount}}
• *Paid Amount*  : ₹{{cash}}
{{creditSection}}{{outstandingSection}}{{dueDateSection}}━━━━━━━━━━━━━━━━━━
Thank you for supplying quality products to us.
*{{shopName}}* | 📞 {{phone}}
_*{{tagline}}*_`
  },

  // 🔄 Sale Return Presets (विक्री परत / Credit Note)
  SALE_RETURN: {
    BUSY_EXACT: `Dear *{{customerName}}*,

*Thank you for choosing us !*


*We are pleased to inform you that your sale return has been recorded.*

Return Details:
Vch No.: *{{voucherNo}}*
Date: *{{date}}*
Amount: *{{amount}}*
{{outstandingSection}}
*We appreciate your business and look forward to serving you again.*

Warm regards,
_*{{shopName}}*_
_*{{tagline}}*_
SALE RETURN`,

    MARATHI: `नमस्कार *{{customerName}} जी*{{villageWithParen}} 🙏
*{{shopName}}* कडून माल विक्री परत (Sale Return / Credit Note) नोंद तपशील:

🔄 *विक्री परत तपशील (Sale Return):*
━━━━━━━━━━━━━━━━━━
🔹 *बिल क्र.*    : {{voucherNo}}
🔹 *तारीख*      : {{date}}
🔹 *परत रक्कम*  : ₹{{amount}}
{{creditSection}}{{outstandingSection}}━━━━━━━━━━━━━━━━━━
आमच्या सेवेबद्दल काही सूचना असल्यास नक्की कळवा. 🙏
🌱 *{{shopName}}*
📞 मो. {{phone}}
_*{{tagline}}*_`,

    BILINGUAL: `Dear *{{customerName}}*{{villageWithParen}} 🙏
Sale Return / Credit Note recorded at *{{shopName}}*.

🔄 *Sale Return / विक्री परत तपशील:*
━━━━━━━━━━━━━━━━━━
🔹 *Return No / बिल क्र.*: {{voucherNo}}
🔹 *Date / तारीख*        : {{date}}
🔹 *Amount / परत रक्कम*  : ₹{{amount}}
{{creditSection}}{{outstandingSection}}━━━━━━━━━━━━━━━━━━
Thank you for your business & cooperation!
🌱 *{{shopName}}* | 📞 {{phone}}
_*{{tagline}}*_`,

    ENGLISH: `Dear *{{customerName}}*{{villageWithParen}},

Your Sale Return / Credit Note has been recorded at *{{shopName}}*.

🔄 *Sale Return Details:*
━━━━━━━━━━━━━━━━━━
• *Return / Bill No*: {{voucherNo}}
• *Date*            : {{date}}
• *Return Amount*   : ₹{{amount}}
{{creditSection}}{{outstandingSection}}━━━━━━━━━━━━━━━━━━
Thank you for your cooperation.
*{{shopName}}* | 📞 {{phone}}
_*{{tagline}}*_`
  }
};

// Legacy top-level access alias
const LEGACY_PRESET_TEMPLATES = {
  MARATHI: PRESET_TEMPLATES.INVOICE.MARATHI,
  BILINGUAL: PRESET_TEMPLATES.INVOICE.BILINGUAL,
  ENGLISH: PRESET_TEMPLATES.INVOICE.ENGLISH
};

/**
 * Transforms raw text from Busy into the user-selected template format
 */
function formatBusyMessage(rawText, settings = {}, options = {}) {
  const normalizedOpts = typeof options === 'string' ? { phone: options } : (options || {});
  // Only bypass formatting if reformatting is explicitly turned off
  if (settings.busyReformatEnabled === false) {
    return rawText;
  }

  const parsed = parseBusyMessage(rawText, normalizedOpts);
  if (!parsed) {
    // If not a recognized structured message, return rawText safely
    return rawText;
  }

  const formatStyle = (settings.busyMessageFormat || 'MARATHI').toUpperCase();
  const shopName = (settings.busyShopName || settings.companyName || options.companyName || options.shopName || '').trim();
  const shopPhone = (settings.busyShopPhone || settings.phone || options.phone || options.shopPhone || '').trim();
  const upiId = settings.busyUpiId || '';
  const includeUpi = settings.busyIncludeUpi !== false;
  const rawTagline = settings.busyTagline || settings.tagline || '';
  const tagline = rawTagline ? (rawTagline.startsWith('#') ? rawTagline : `#${rawTagline}`) : '';
  const customNote = settings.busyCustomNote || '';

  // Select appropriate template according to detected document type
  let template = null;
  const docType = parsed.docType || 'INVOICE';

  if (docType === 'RECEIPT') {
    if (settings.busyReceiptTemplate && settings.busyReceiptTemplate.trim()) {
      template = settings.busyReceiptTemplate.trim();
    }
  } else if (docType === 'PAYMENT') {
    if (settings.busyPaymentTemplate && settings.busyPaymentTemplate.trim()) {
      template = settings.busyPaymentTemplate.trim();
    }
  } else if (docType === 'REMINDER') {
    if (settings.busyReminderTemplate && settings.busyReminderTemplate.trim()) {
      template = settings.busyReminderTemplate.trim();
    }
  } else if (docType === 'PURCHASE') {
    if (settings.busyPurchaseTemplate && settings.busyPurchaseTemplate.trim()) {
      template = settings.busyPurchaseTemplate.trim();
    }
  } else if (docType === 'SALE_RETURN') {
    if (settings.busySaleReturnTemplate && settings.busySaleReturnTemplate.trim()) {
      template = settings.busySaleReturnTemplate.trim();
    }
  } else {
    // INVOICE
    if (settings.busyCustomTemplate && settings.busyCustomTemplate.trim()) {
      template = settings.busyCustomTemplate.trim();
    }
  }

  if (!template) {
    const typeTemplates = PRESET_TEMPLATES[docType] || PRESET_TEMPLATES.INVOICE;
    const resolvedStyle = (formatStyle === 'CUSTOM' ? 'MARATHI' : formatStyle);
    template = typeTemplates[resolvedStyle] || typeTemplates.MARATHI || PRESET_TEMPLATES.INVOICE.MARATHI;
  }

  // Dynamic values
  const custName = normalizedOpts.customerName || parsed.customerName || (docType === 'PURCHASE' ? 'सन्माननीय पुरवठादार' : 'सन्माननीय ग्राहक');
  const villageWithParen = parsed.village ? ` (${parsed.village})` : '';
  const vch = normalizedOpts.voucherNo || normalizedOpts.vchNo || parsed.voucherNo || '-';
  const dt = normalizedOpts.date || parsed.date || new Date().toLocaleDateString('en-IN');
  const amt = normalizedOpts.amount !== undefined && normalizedOpts.amount !== null && String(normalizedOpts.amount) !== '' ? String(normalizedOpts.amount) : (parsed.amount || '0.00');
  const csh = parsed.cash || (parsed.isPaidFull ? amt : '0.00');
  const crd = parsed.credit || '0.00';
  const outAmt = parsed.outstanding || '0.00';
  const pMode = normalizedOpts.paymentMode || parsed.paymentMode || normalizedOpts.instType || parsed.instType || '';

  // ── Smart Paid-in-Full Logic ──
  // If customer/shop paid full (no credit & no remaining balance), completely HIDE outstanding line!
  let outstandingSection = '';
  let creditSection = '';

  const numAmt = parseFloat(String(amt).replace(/,/g, '')) || 0;
  const numCash = parseFloat(String(csh).replace(/,/g, '')) || 0;
  const numCredit = parseFloat(String(crd).replace(/,/g, '')) || 0;
  const numOutstanding = parseFloat(String(outAmt).replace(/,/g, '')) || 0;

  if (parsed.isPaidFull) {
    // Paid in full! Do NOT show outstanding balance line.
    outstandingSection = '';
    if (formatStyle === 'BUSY_EXACT') {
      creditSection = `Settlement Details :\nCash : *${csh}*\nCredit : *0.00*\n`;
    } else if (docType === 'PURCHASE') {
      if (formatStyle === 'MARATHI') {
        creditSection = `🔹 *स्थिती*: पूर्ण रक्कम अदा (Paid in Full) ✅\n`;
      } else if (formatStyle === 'BILINGUAL') {
        creditSection = `🔹 *Status*: Paid in Full / पूर्ण अदा ✅\n`;
      } else {
        creditSection = `• *Status*: Paid in Full ✅\n`;
      }
    } else {
      if (formatStyle === 'MARATHI') {
        creditSection = `🔹 *स्थिती*: पूर्ण रोख जमा (Paid in Full) ✅\n`;
      } else if (formatStyle === 'BILINGUAL') {
        creditSection = `🔹 *Status*: Paid in Full / पूर्ण जमा ✅\n`;
      } else {
        creditSection = `• *Status*: Paid in Full ✅\n`;
      }
    }
  } else {
    // Has credit or remaining balance
    if (formatStyle === 'BUSY_EXACT') {
      creditSection = `Settlement Details :\nCash : *${csh}*\nCredit : *${crd}*\n`;
    } else if (numCredit > 0) {
      if (docType === 'PURCHASE') {
        if (formatStyle === 'MARATHI') {
          creditSection = `🔹 *बाकी रक्कम (Credit)*: ₹${crd}\n`;
        } else if (formatStyle === 'BILINGUAL') {
          creditSection = `🔹 *Balance Due / बाकी*: ₹${crd}\n`;
        } else {
          creditSection = `• *Credit Due*: ₹${crd}\n`;
        }
      } else {
        if (formatStyle === 'MARATHI') {
          creditSection = `🔹 *बाकी (Credit)*: ₹${crd}\n`;
        } else if (formatStyle === 'BILINGUAL') {
          creditSection = `🔹 *Credit / उधारी*: ₹${crd}\n`;
        } else {
          creditSection = `• *Credit Due*: ₹${crd}\n`;
        }
      }
    }

    if (numOutstanding > 0) {
      if (settings.busyOutstandingTemplate && settings.busyOutstandingTemplate.trim()) {
        outstandingSection = settings.busyOutstandingTemplate
          .replace(/{{outstanding}}/g, outAmt)
          .replace(/{{balance}}/g, outAmt)
          .replace(/{{totalOutstanding}}/g, outAmt)
          .replace(/{{credit}}/g, crd)
          .replace(/{{customerName}}/g, custName)
          .replace(/{{partyName}}/g, custName)
          .replace(/{{amount}}/g, amt)
          .trim() + '\n';
      } else if (formatStyle === 'BUSY_EXACT') {
        outstandingSection = `Outstanding : *${outAmt}*\n`;
      } else if (docType === 'PURCHASE') {
        if (formatStyle === 'MARATHI') {
          outstandingSection = `🔹 *चालू एकूण देणे (Balance)*: ₹${outAmt}\n`;
        } else if (formatStyle === 'BILINGUAL') {
          outstandingSection = `🔹 *Total Due / एकूण देणे*: ₹${outAmt}\n`;
        } else {
          outstandingSection = `• *Total Due*: ₹${outAmt}\n`;
        }
      } else {
        if (formatStyle === 'MARATHI') {
          outstandingSection = `🔹 *चालू एकूण बाकी*: ₹${outAmt}\n`;
        } else if (formatStyle === 'BILINGUAL') {
          outstandingSection = `🔹 *Total Balance / एकूण बाकी*: ₹${outAmt}\n`;
        } else {
          outstandingSection = `• *Total Balance*: ₹${outAmt}\n`;
        }
      }
    }
  }

  // ── Running Ledger Balance Logic ──
  const closingBalNum = normalizedOpts.closingBalance !== undefined
    ? (parseFloat(normalizedOpts.closingBalance) || 0)
    : (parsed.closingBalance !== undefined ? (parseFloat(parsed.closingBalance) || 0) : numOutstanding);

  const prevBalNum = normalizedOpts.previousBalance !== undefined
    ? (parseFloat(normalizedOpts.previousBalance) || 0)
    : (parsed.previousBalance !== undefined
        ? (parseFloat(parsed.previousBalance) || 0)
        : (docType === 'INVOICE'
            ? Math.max(0, closingBalNum - numCredit)
            : (docType === 'RECEIPT' ? (closingBalNum + numAmt) : closingBalNum)));

  const prevBalStr = prevBalNum.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const closeBalStr = (closingBalNum <= 0) ? '0.00' : closingBalNum.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const runningBalStr = closeBalStr;

  let reconciliationSection = '';
  if (docType === 'RECEIPT') {
    if (formatStyle === 'BUSY_EXACT') {
      reconciliationSection = `Previous Balance : *₹${prevBalStr}*\nAmount Received  : *₹${amt}*\nUpdated Balance  : *₹${closeBalStr}*${closingBalNum <= 0 ? ' (Paid in Full ✅)' : ''}\n`;
    } else if (formatStyle === 'MARATHI') {
      if (closingBalNum <= 0) {
        reconciliationSection = `🔹 *मागील बाकी (Prev)*: ₹${prevBalStr}\n🔹 *जमा रक्कम (Recd)*: ₹${amt}\n🔹 *चालू शिल्लक बाकी (Running Bal)*: ₹0.00 (खाते निरंक / Paid in Full ✅)\n`;
      } else {
        reconciliationSection = `🔹 *मागील बाकी (Prev)*: ₹${prevBalStr}\n🔹 *जमा रक्कम (Recd)*: ₹${amt}\n🔹 *चालू शिल्लक बाकी (Running Bal)*: ₹${closeBalStr}\n`;
      }
    } else if (formatStyle === 'BILINGUAL') {
      if (closingBalNum <= 0) {
        reconciliationSection = `🔹 *Prev Bal / मागील बाकी*: ₹${prevBalStr}\n🔹 *Paid / जमा रक्कम*      : ₹${amt}\n🔹 *Running Bal / चालू बाकी*: ₹0.00 (Paid in Full ✅)\n`;
      } else {
        reconciliationSection = `🔹 *Prev Bal / मागील बाकी*: ₹${prevBalStr}\n🔹 *Paid / जमा रक्कम*      : ₹${amt}\n🔹 *Running Bal / चालू बाकी*: ₹${closeBalStr}\n`;
      }
    } else {
      if (closingBalNum <= 0) {
        reconciliationSection = `• *Previous Balance*: ₹${prevBalStr}\n• *Amount Received* : ₹${amt}\n• *Running Balance* : ₹0.00 (Paid in Full ✅)\n`;
      } else {
        reconciliationSection = `• *Previous Balance*: ₹${prevBalStr}\n• *Amount Received* : ₹${amt}\n• *Running Balance* : ₹${closeBalStr}\n`;
      }
    }
  } else if (docType === 'PAYMENT') {
    reconciliationSection = '';
  }

  // ── Universal Running Balance Section (Available for INVOICE, RECEIPT, REMINDER, etc.) ──
  let runningBalanceSection = '';
  if (docType === 'INVOICE') {
    if (parsed.isPaidFull) {
      if (formatStyle === 'MARATHI') {
        runningBalanceSection = `🔹 *चालू खाते बाकी (Running Bal)*: ₹0.00 (खाते निरंक ✅)\n`;
      } else if (formatStyle === 'BILINGUAL') {
        runningBalanceSection = `🔹 *Running Balance / चालू बाकी*: ₹0.00 (Cleared ✅)\n`;
      } else if (formatStyle === 'BUSY_EXACT') {
        runningBalanceSection = `Running Balance : *0.00* (Cleared)\n`;
      } else {
        runningBalanceSection = `• *Running Balance*: ₹0.00 (Cleared ✅)\n`;
      }
    } else {
      if (formatStyle === 'MARATHI') {
        runningBalanceSection = `📊 *चालू खाते बाकी तपशील (Running Balance):*\n` +
          `🔹 *मागील बाकी (Prev Bal)*: ₹${prevBalStr}\n` +
          `🔹 *चालू बिल (Bill)*      : +₹${amt}\n` +
          (numCash > 0 ? `🔹 *जमा रोख (Cash)*     : -₹${csh}\n` : '') +
          `🔹 *चालू शिल्लक बाकी (Net)* : ₹${runningBalStr}\n`;
      } else if (formatStyle === 'BILINGUAL') {
        runningBalanceSection = `📊 *Running Balance / चालू खाते बाकी:*\n` +
          `🔹 *Prev Bal / मागील बाकी*: ₹${prevBalStr}\n` +
          `🔹 *This Bill / चालू बिल* : +₹${amt}\n` +
          (numCash > 0 ? `🔹 *Paid / जमा रोख*       : -₹${csh}\n` : '') +
          `🔹 *Running Bal / चालू बाकी*: ₹${runningBalStr}\n`;
      } else if (formatStyle === 'BUSY_EXACT') {
        runningBalanceSection = `Prev Balance    : *${prevBalStr}*\n` +
          `Current Bill    : *+${amt}*\n` +
          (numCash > 0 ? `Cash Paid       : *-${csh}*\n` : '') +
          `Running Balance : *${runningBalStr}*\n`;
      } else {
        runningBalanceSection = `📊 *Running Ledger Balance:*\n` +
          `• *Previous Balance*: ₹${prevBalStr}\n` +
          `• *Current Bill*    : +₹${amt}\n` +
          (numCash > 0 ? `• *Cash Paid*       : -₹${csh}\n` : '') +
          `• *Running Balance* : ₹${runningBalStr}\n`;
      }
    }
  } else if (docType === 'RECEIPT') {
    runningBalanceSection = reconciliationSection;
  } else if (docType === 'REMINDER') {
    if (formatStyle === 'MARATHI') {
      runningBalanceSection = `📊 *चालू खाते शिल्लक बाकी (Running Balance):* ₹${runningBalStr}\n`;
    } else if (formatStyle === 'BILINGUAL') {
      runningBalanceSection = `📊 *Running Balance / चालू खाते बाकी:* ₹${runningBalStr}\n`;
    } else {
      runningBalanceSection = `📊 *Running Ledger Balance:* ₹${runningBalStr}\n`;
    }
  }

  // ── Bank Details for Payment / Receipt Voucher ──
  // instType: fall back to parsed.paymentMode (e.g. BUSY sends 'Mode: NEFT' or 'Trans Type: NEFT')
  const instType = normalizedOpts.instType || parsed.instType || normalizedOpts.paymentMode || parsed.paymentMode || '';
  const refNo = normalizedOpts.instNo || normalizedOpts.refNo || parsed.instNo || parsed.refNo || '';
  const bankName = normalizedOpts.bankName || parsed.bankName || '';
  const shortNarration = normalizedOpts.shortNarration || parsed.shortNarration || '';
  // longNarration: check longNarration, then parsed remark/narration, and avoid repeating instType
  const _rawShortNarr = normalizedOpts.shortNarration || parsed.shortNarration || '';
  const _isShortNarrUseless = !_rawShortNarr || _rawShortNarr.trim().toUpperCase() === (instType || '').trim().toUpperCase();
  const longNarration = normalizedOpts.longNarration || parsed.longNarration ||
                        normalizedOpts.narration || parsed.narration ||
                        (_isShortNarrUseless ? '' : _rawShortNarr) || '';
  const narration = normalizedOpts.narration || parsed.narration || longNarration || shortNarration || '';
  let bankDetailsSection = '';
  if (bankName || refNo || instType) {
    if (formatStyle === 'MARATHI') {
      bankDetailsSection = `${instType && instType !== 'Cash' ? `🔹 *पेमेंट प्रकार*: ${instType}\n` : ''}${bankName ? `🔹 *बँक*: ${bankName}\n` : ''}${refNo ? `🔹 *UTR/Cheque*: ${refNo}\n` : ''}`;
    } else if (formatStyle === 'BILINGUAL') {
      bankDetailsSection = `${instType && instType !== 'Cash' ? `🔹 *Mode / प्रकार*: ${instType}\n` : ''}${bankName ? `🔹 *Bank / बँक*: ${bankName}\n` : ''}${refNo ? `🔹 *Ref / UTR*: ${refNo}\n` : ''}`;
    } else if (formatStyle === 'BUSY_EXACT') {
      bankDetailsSection = `${instType && instType !== 'Cash' ? `Payment Mode : *${instType}*\n` : ''}${bankName ? `Bank Name : *${bankName}*\n` : ''}${refNo ? `Ref / UTR No : *${refNo}*\n` : ''}`;
    } else {
      bankDetailsSection = `${instType && instType !== 'Cash' ? `• *Payment Mode*: ${instType}\n` : ''}${bankName ? `• *Bank*: ${bankName}\n` : ''}${refNo ? `• *UTR / Cheque*: ${refNo}\n` : ''}`;
    }
  }

  // ── Narration Section (Conditional) ──
  let narrationSection = '';
  if (narration) {
    if (formatStyle === 'MARATHI') {
      narrationSection = `🔹 *शेरा (Narration)*: ${narration}\n`;
    } else if (formatStyle === 'BILINGUAL') {
      narrationSection = `🔹 *Narration / शेरा*: ${narration}\n`;
    } else if (formatStyle === 'BUSY_EXACT') {
      narrationSection = `Narration : *${narration}*\n`;
    } else {
      narrationSection = `• *Narration*: ${narration}\n`;
    }
  }

  // ── Instrument Section (Conditional) ──
  let instSection = '';
  if (instType || refNo) {
    if (formatStyle === 'MARATHI') {
      instSection = `${instType ? `🔹 *पेमेंट प्रकार*: ${instType}\n` : ''}${refNo ? `🔹 *UTR / धनादेश क्र.*: ${refNo}\n` : ''}`;
    } else if (formatStyle === 'BILINGUAL') {
      instSection = `${instType ? `🔹 *Mode / प्रकार*: ${instType}\n` : ''}${refNo ? `🔹 *UTR / Ref No*: ${refNo}\n` : ''}`;
    } else if (formatStyle === 'BUSY_EXACT') {
      instSection = `${instType ? `Inst Type : *${instType}*\n` : ''}${refNo ? `Inst / Ref No : *${refNo}*\n` : ''}`;
    } else {
      instSection = `${instType ? `• *Payment Mode*: ${instType}\n` : ''}${refNo ? `• *Ref / UTR No*: ${refNo}\n` : ''}`;
    }
  }

  // ── Reference Bill Details (Conditional) ──
  const refBillNo = normalizedOpts.refBillNo || parsed.refBillNo || '';
  const refBillDate = normalizedOpts.refBillDate || parsed.refBillDate || '';
  const refBillAmount = normalizedOpts.refBillAmount !== undefined && normalizedOpts.refBillAmount !== null && normalizedOpts.refBillAmount !== ''
    ? String(normalizedOpts.refBillAmount)
    : (parsed.refBillAmount || '');

  let refBillDetails = '';
  if (refBillNo) {
    refBillDetails = `Bill No: ${refBillNo}${refBillDate ? ` (${refBillDate})` : ''}${refBillAmount ? ` - ₹${refBillAmount}` : ''}`;
  }

  let refBillSection = '';
  if (refBillNo) {
    if (formatStyle === 'MARATHI') {
      refBillSection = `🧾 *संदर्भ बिल तपशील (Ref Bill):*\n🔹 *बिल क्र.*: ${refBillNo}\n${refBillDate ? `🔹 *तारीख*: ${refBillDate}\n` : ''}${refBillAmount ? `🔹 *रक्कम*: ₹${refBillAmount}\n` : ''}`;
    } else if (formatStyle === 'BILINGUAL') {
      refBillSection = `🧾 *Reference Bill / संदर्भ बिल:*\n🔹 *Bill No / बिल क्र.*: ${refBillNo}\n${refBillDate ? `🔹 *Date / तारीख*: ${refBillDate}\n` : ''}${refBillAmount ? `🔹 *Amount / रक्कम*: ₹${refBillAmount}\n` : ''}`;
    } else if (formatStyle === 'BUSY_EXACT') {
      refBillSection = `Ref Bill No : *${refBillNo}*\n${refBillDate ? `Ref Bill Date : *${refBillDate}*\n` : ''}${refBillAmount ? `Ref Bill Amount : *${refBillAmount}*\n` : ''}`;
    } else {
      refBillSection = `🧾 *Reference Bill Details:*\n• *Bill No*    : ${refBillNo}\n${refBillDate ? `• *Bill Date*  : ${refBillDate}\n` : ''}${refBillAmount ? `• *Bill Amount*: ₹${refBillAmount}\n` : ''}`;
    }
  }

  // ── Due Date / Payment Promise Date Logic ──
  const dueDate = parsed.dueDate || '';
  let dueDateSection = '';
  if (dueDate) {
    if (formatStyle === 'BUSY_EXACT') {
      dueDateSection = `Payment Promise Date :*${dueDate}*\n`;
    } else if (docType === 'PURCHASE') {
      if (formatStyle === 'MARATHI') {
        dueDateSection = `🔹 *पेमेंट मुदत (Promise Date)*: ${dueDate}\n`;
      } else if (formatStyle === 'BILINGUAL') {
        dueDateSection = `🔹 *Payment Promise Date / मुदत*: ${dueDate}\n`;
      } else {
        dueDateSection = `• *Payment Promise Date*: ${dueDate}\n`;
      }
    } else {
      if (formatStyle === 'MARATHI') {
        dueDateSection = `🔹 *पेमेंट मुदत तारीख*: ${dueDate}\n`;
      } else if (formatStyle === 'BILINGUAL') {
        dueDateSection = `🔹 *Payment Due Date / मुदत*: ${dueDate}\n`;
      } else {
        dueDateSection = `• *Payment Promise Date*: ${dueDate}\n`;
      }
    }
  }

  // Calculate payment target amount for UPI
  // If disbursement (PAYMENT) or inward (PURCHASE), UPI section is SUPPRESSED entirely
  let upiSection = '';
  let payAmount = 0;

  const invoiceUpiMode = settings.busyInvoiceUpiMode || 'BILL_AMOUNT';

  if (docType === 'REMINDER') {
    payAmount = numOutstanding > 0 ? numOutstanding : numCredit;
  } else if (docType === 'INVOICE') {
    if (invoiceUpiMode === 'DUE_AMOUNT') {
      // Only include if there is pending credit or outstanding balance
      payAmount = numCredit > 0 ? numCredit : (numOutstanding > 0 ? numOutstanding : 0);
    } else if (invoiceUpiMode === 'AUTO') {
      payAmount = numCredit > 0 ? numCredit : (numAmt > 0 ? numAmt : numOutstanding);
    } else {
      // 'BILL_AMOUNT': Generate for bill amount if present, or dues
      payAmount = numAmt > 0 ? numAmt : (numCredit > 0 ? numCredit : numOutstanding);
    }
  } else if (docType === 'RECEIPT') {
    payAmount = numOutstanding > 0 ? numOutstanding : 0;
  }

  if (includeUpi && upiId && payAmount > 0 && docType !== 'PAYMENT' && docType !== 'PURCHASE' && docType !== 'SALE_RETURN') {
    const link = generateUpiLink(upiId, shopName, payAmount);
    if (link) {
      if (settings.busyUpiTemplate && settings.busyUpiTemplate.trim()) {
        const formattedPayAmt = typeof payAmount === 'number' ? payAmount.toFixed(2) : String(payAmount);
        upiSection = '\n' + settings.busyUpiTemplate
          .replace(/{{upiLink}}/g, link)
          .replace(/{{amount}}/g, formattedPayAmt)
          .replace(/{{payAmount}}/g, formattedPayAmt)
          .replace(/{{billAmount}}/g, amt)
          .replace(/{{outstanding}}/g, outAmt)
          .replace(/{{credit}}/g, crd)
          .replace(/{{shopName}}/g, shopName)
          .replace(/{{upiId}}/g, upiId)
          .replace(/{{customerName}}/g, custName)
          .replace(/{{partyName}}/g, custName)
          .replace(/{{voucherNo}}/g, vch)
          .trim() + '\n';
      } else if (formatStyle === 'BUSY_EXACT') {
        upiSection = `\nPay via UPI (GPay/PhonePe):\n${link}\n`;
      } else if (formatStyle === 'MARATHI') {
        upiSection = (docType === 'INVOICE' && payAmount === numAmt)
          ? `\n💳 *बिल भरण्यासाठी UPI पेमेंट लिंक (PhonePe/GPay):*\n${link}\n`
          : `\n💳 *बाकी भरण्यासाठी UPI लिंक (PhonePe/GPay):*\n${link}\n`;
      } else if (formatStyle === 'BILINGUAL') {
        upiSection = `\n💳 *Pay via UPI (PhonePe / GPay / Paytm):*\n${link}\n`;
      } else {
        upiSection = `\n💳 *Pay via UPI:*\n${link}\n`;
      }
    }
  }

  // Universal singleUpiLink: Available whenever upiId is provided, for direct use with {{upiLink}}
  const upiLinkAmount = payAmount > 0 ? payAmount : (numAmt > 0 ? numAmt : 0);
  const singleUpiLink = (upiId && docType !== 'PAYMENT' && docType !== 'PURCHASE' && docType !== 'SALE_RETURN')
    ? generateUpiLink(upiId, shopName, upiLinkAmount)
    : '';

  // ── Digital Passbook & Detailed Ledger PDF Link Generation ──
  const targetPhone = normalizedOpts.phone || normalizedOpts.customerMobile || normalizedOpts.mobile || options.phone || options.customerMobile || options.mobile || parsed.mobileNo || '';
  let passbookLink = '';
  let statementPdfLink = '';
  let passbookSection = '';
  let ledgerPdfSection = '';

  const includePassbook = settings.busyIncludePassbook !== false && settings.enableDigitalPassbook !== false;
  const includeLedgerPdf = settings.enableLedgerPdfSharing !== false &&
    settings.busyStatementPdfEnabled !== false &&
    settings.busyIncludeStatementPdf !== false &&
    settings.includeStatementPdf !== false &&
    options.includeLedgerPdf !== false;

  if ((includePassbook || includeLedgerPdf) && passbookService && targetPhone) {
    try {
      const cleanPhone = passbookService.normalizePhone(targetPhone);
      if (cleanPhone && cleanPhone.length === 10) {
        const token = passbookService.generatePassbookToken(cleanPhone);
        if (token) {
          const rawBase = (settings.busyPassbookBaseUrl || settings.passbookBaseUrl || options.baseUrl || 'https://passbook.busysync.in').trim();
          const baseUrl = (rawBase.includes('localhost') || rawBase.includes('127.0.0.1') || !rawBase.startsWith('http'))
            ? 'https://passbook.busysync.in'
            : rawBase.replace(/\/+$/, '');

          if (includePassbook) {
            passbookLink = `${baseUrl}/p/${token}`;
          }
          if (includeLedgerPdf) {
            statementPdfLink = `${baseUrl}/api/passbook/${token}/statement-pdf`;
          }

          let pbLine = '';
          let pdfLine = '';

          if (formatStyle === 'BUSY_EXACT') {
            if (passbookLink) {
              pbLine = docType === 'RECEIPT'
                ? `Digital Passbook & Account Details:\n${passbookLink}`
                : `Digital Passbook & Bill Copies:\n${passbookLink}`;
            }
            if (statementPdfLink) {
              pdfLine = `Detailed Account Ledger (PDF):\n${statementPdfLink}`;
              ledgerPdfSection = `\nDetailed Account Ledger (PDF):\n${statementPdfLink}\n`;
            }
          } else if (formatStyle === 'MARATHI') {
            if (passbookLink) {
              pbLine = docType === 'RECEIPT'
                ? `📱 *आपले डिजिटल पासबुक:*\n👉 ${passbookLink}`
                : `📱 *आपले डिजिटल पासबुक व जुनी सर्व बिले:*\n👉 ${passbookLink}`;
            }
            if (statementPdfLink) {
              pdfLine = `📄 *सविस्तर खाते उतारा (Detailed Ledger PDF):*\n👉 ${statementPdfLink}`;
              ledgerPdfSection = `\n📄 *सविस्तर खाते उतारा डाउनलोड करा (Detailed Ledger PDF):*\n👉 ${statementPdfLink}\n`;
            }
          } else if (formatStyle === 'BILINGUAL') {
            if (passbookLink) {
              pbLine = docType === 'RECEIPT'
                ? `📱 *Digital Passbook / डिजिटल पासबुक:*\n👉 ${passbookLink}`
                : `📱 *Digital Passbook & Bills / डिजिटल पासबुक:*\n👉 ${passbookLink}`;
            }
            if (statementPdfLink) {
              pdfLine = `📄 *Detailed Account Ledger PDF / खाते उतारा:*\n👉 ${statementPdfLink}`;
              ledgerPdfSection = `\n📄 *Detailed Account Ledger PDF / खाते उतारा:*\n👉 ${statementPdfLink}\n`;
            }
          } else {
            if (passbookLink) {
              pbLine = docType === 'RECEIPT'
                ? `📱 *View Digital Passbook & Account:*\n👉 ${passbookLink}`
                : `📱 *View Digital Passbook & Bills:*\n👉 ${passbookLink}`;
            }
            if (statementPdfLink) {
              pdfLine = `📄 *Detailed Account Ledger PDF:*\n👉 ${statementPdfLink}`;
              ledgerPdfSection = `\n📄 *Download Detailed Account Ledger PDF:*\n👉 ${statementPdfLink}\n`;
            }
          }

          const activeParts = [pbLine, pdfLine].filter(Boolean);
          passbookSection = activeParts.length > 0 ? `\n${activeParts.join('\n\n')}\n` : '';
        }
      }
    } catch  {}
  }

  // Universal Placeholder Tag Replacement (Supporting all synonyms & aliases)
  let formatted = template
    // Customer / Supplier Name Aliases
    .replace(/{{customerName}}/g, custName)
    .replace(/{{partyName}}/g, custName)
    .replace(/{{supplierName}}/g, custName)
    .replace(/{{vendorName}}/g, custName)
    .replace(/{{name}}/g, custName)
    // Village / Address
    .replace(/{{villageWithParen}}/g, villageWithParen)
    .replace(/{{village}}/g, parsed.village || '')
    .replace(/{{city}}/g, parsed.village || '')
    // Voucher / Bill / Invoice No
    .replace(/{{voucherNo}}/g, vch)
    .replace(/{{vchNo}}/g, vch)
    .replace(/{{invoiceNo}}/g, vch)
    .replace(/{{billNo}}/g, vch)
    // Date
    .replace(/{{date}}/g, dt)
    .replace(/{{billDate}}/g, dt)
    // Amount
    .replace(/{{amount}}/g, amt)
    .replace(/{{totalAmount}}/g, amt)
    .replace(/{{billAmount}}/g, amt)
    // Cash / Paid
    .replace(/{{cash}}/g, csh)
    .replace(/{{paid}}/g, csh)
    .replace(/{{paidAmount}}/g, csh)
    // Credit / Due
    .replace(/{{credit}}/g, crd)
    .replace(/{{udhaari}}/g, crd)
    .replace(/{{dueAmount}}/g, crd)
    // Outstanding / Balance
    .replace(/{{outstanding}}/g, parsed.isPaidFull ? '0.00' : (parsed.outstanding || '0.00'))
    .replace(/{{balance}}/g, parsed.isPaidFull ? '0.00' : (parsed.outstanding || '0.00'))
    .replace(/{{totalOutstanding}}/g, parsed.isPaidFull ? '0.00' : (parsed.outstanding || '0.00'))
    .replace(/{{previousBalance}}/g, prevBalStr)
    .replace(/{{prevBalance}}/g, prevBalStr)
    .replace(/{{closingBalance}}/g, closeBalStr)
    .replace(/{{closeBalance}}/g, closeBalStr)
    .replace(/{{newBalance}}/g, closeBalStr)
    .replace(/{{runningBalance}}/g, runningBalStr)
    .replace(/{{runningBal}}/g, runningBalStr)
    .replace(/{{ledgerBalance}}/g, runningBalStr)
    // Sections (with smart paid-in-full suppression)
    .replace(/{{creditSection}}/g, creditSection)
    .replace(/{{outstandingSection}}/g, outstandingSection)
    .replace(/{{reconciliationSection}}/g, reconciliationSection)
    .replace(/{{runningBalanceSection}}/g, runningBalanceSection)
    .replace(/{{dueDateSection}}/g, dueDateSection)
    .replace(/{{dueDate}}/g, dueDate)
    .replace(/{{promiseDate}}/g, dueDate)
    .replace(/{{paymentPromiseDate}}/g, dueDate)
    .replace(/{{upiSection}}/g, upiSection)
    .replace(/{{upiLink}}/g, singleUpiLink)
    .replace(/{{passbookSection}}/g, passbookSection)
    .replace(/{{passbookLink}}/g, passbookLink)
    .replace(/{{passbookUrl}}/g, passbookLink)
    .replace(/{{statementPdfLink}}/g, statementPdfLink)
    .replace(/{{statementPdfUrl}}/g, statementPdfLink)
    .replace(/{{ledgerPdfLink}}/g, statementPdfLink)
    .replace(/{{ledgerPdfUrl}}/g, statementPdfLink)
    .replace(/{{ledgerPdfSection}}/g, ledgerPdfSection)
    // Mode & Instrument
    .replace(/{{paymentMode}}/gi, pMode || instType)
    .replace(/{{mode}}/gi, pMode || instType)
    .replace(/{{instType}}/gi, instType || pMode)
    .replace(/{{instrumentType}}/gi, instType || pMode)
    .replace(/{{instNo}}/gi, refNo)
    .replace(/{{instrumentNo}}/gi, refNo)
    .replace(/{{refNo}}/gi, refNo)
    .replace(/{{referenceNo}}/gi, refNo)
    .replace(/{{utrNo}}/gi, refNo)
    .replace(/{{chequeNo}}/gi, refNo)
    .replace(/{{shortNarration}}/gi, shortNarration)
    .replace(/{{longNarration}}/gi, longNarration)
    .replace(/{{narration}}/gi, narration)
    .replace(/{{remarks}}/gi, narration || longNarration)
    .replace(/{{remark}}/gi, narration || longNarration)
    .replace(/{{notes}}/gi, narration || longNarration)
    .replace(/{{note}}/gi, narration || longNarration)
    .replace(/{{narrationSection}}/gi, narrationSection)
    .replace(/{{instSection}}/gi, instSection)
    // Bank & UTR Details
    .replace(/{{bankDetailsSection}}/gi, bankDetailsSection)
    .replace(/{{bankName}}/gi, bankName)
    // Reference Bill Details
    .replace(/{{refBillNo}}/gi, refBillNo)
    .replace(/{{refBillDate}}/gi, refBillDate)
    .replace(/{{refBillAmount}}/gi, refBillAmount)
    .replace(/{{refBillAmt}}/gi, refBillAmount)
    .replace(/{{refBillDetails}}/gi, refBillDetails)
    .replace(/{{refBillSection}}/gi, refBillSection)
    .replace(/{{billDetails}}/gi, refBillDetails)
    // Shop Branding
    .replace(/{{shopName}}/g, shopName)
    .replace(/{{companyName}}/g, shopName)
    .replace(/{{phone}}/g, shopPhone)
    .replace(/{{shopPhone}}/g, shopPhone)
    .replace(/{{mobile}}/g, shopPhone)
    .replace(/{{tagline}}/g, tagline)
    .replace(/{{footer}}/g, tagline)
    .replace(/{{customNote}}/g, customNote)
    .replace(/{{rawMessage}}/g, rawText);

  // Auto-append passbook section if enabled and template didn't explicitly place it
  if (passbookSection && !template.includes('{{passbookSection}}') && !template.includes('{{passbookLink}}') && docType !== 'PURCHASE' && docType !== 'PAYMENT') {
    if (formatted.includes(shopName)) {
      const idx = formatted.lastIndexOf(shopName);
      const lineStart = formatted.lastIndexOf('\n', idx);
      const insertIdx = lineStart !== -1 ? lineStart : idx;
      formatted = formatted.substring(0, insertIdx) + '\n' + passbookSection + '\n' + formatted.substring(insertIdx);
    } else {
      formatted += `\n${passbookSection}`;
    }
  }

  // Clean up excessive blank lines
  formatted = formatted.replace(/\n{3,}/g, '\n\n').trim();

  // Smart Anti-Ban Spintax AI resolution: dynamically varies greetings and phrase signatures
  if (settings.spintaxEnabled !== false) {
    formatted = spintaxAi.processSpintax(formatted, {
      spintaxEnabled: true,
      spintaxAiEnabled: settings.spintaxAiEnabled !== false,
      addSalt: false
    });
  }

  return formatted;
}

module.exports = {
  cleanValue,
  detectDocTypeFromLastLine,
  parseBusyMessage,
  parseBusyInvoice,
  formatBusyMessage,
  generateUpiLink,
  PRESET_TEMPLATES,
  LEGACY_PRESET_TEMPLATES
};
