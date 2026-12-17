const fs = require('fs');
const path = require('path');
const unifiedPersistence = require('./unifiedPersistenceService');

const dataDir = path.join(__dirname, '..', '..', 'data');
if (!fs.existsSync(dataDir)) {
  try { fs.mkdirSync(dataDir, { recursive: true }); } catch {}
}

const REVOKED_FILE = path.join(dataDir, 'revoked_passbook_tokens.json');
const SUBMISSIONS_FILE = path.join(dataDir, 'payment_submissions.json');

function readJsonFile(filePath, defaultValue) {
  try {
    if (fs.existsSync(filePath)) {
      const content = fs.readFileSync(filePath, 'utf8');
      return JSON.parse(content);
    }
  } catch (err) {
    console.warn(`[PassbookRevocation] Error reading ${filePath}:`, err.message);
  }
  return defaultValue;
}

function writeJsonFile(filePath, data) {
  try {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
    return true;
  } catch (err) {
    console.error(`[PassbookRevocation] Error writing ${filePath}:`, err.message);
    return false;
  }
}

// ==========================================
// 1. TOKEN REVOCATION & ROTATION
// ==========================================

function getRevokedList() {
  return readJsonFile(REVOKED_FILE, []);
}

function isTokenRevoked(token, phone, accountCode) {
  if (!token && !phone && !accountCode) return false;
  const list = getRevokedList();
  const tokenStr = String(token || '').trim();
  const phoneStr = String(phone || '').replace(/\D/g, '').slice(-10);
  const accStr = String(accountCode || '').trim();

  return list.some(item => {
    if (item.token && tokenStr && item.token === tokenStr) return true;
    if (item.phone && phoneStr && item.phone === phoneStr) return true;
    if (item.accountCode && accStr && item.accountCode === accStr) return true;
    return false;
  });
}

function revokeToken({ token, phone, accountCode, reason, revokedBy }) {
  const list = getRevokedList();
  const entry = {
    id: `REV_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    token: token ? String(token).trim() : null,
    phone: phone ? String(phone).replace(/\D/g, '').slice(-10) : null,
    accountCode: accountCode ? String(accountCode).trim() : null,
    reason: reason || 'Customer requested link revocation / security rotation',
    revokedBy: revokedBy || 'Merchant Admin',
    revokedAt: new Date().toISOString()
  };

  list.push(entry);
  writeJsonFile(REVOKED_FILE, list);
  return entry;
}

function unrevokeToken(idOrToken) {
  const list = getRevokedList();
  const filtered = list.filter(item => item.id !== idOrToken && item.token !== idOrToken && item.phone !== idOrToken && item.accountCode !== idOrToken);
  writeJsonFile(REVOKED_FILE, filtered);
  return { success: true, removedCount: list.length - filtered.length };
}

// ==========================================
// 2. PAYMENT UTR & PROOF SUBMISSION
// ==========================================

function getPaymentSubmissions() {
  return readJsonFile(SUBMISSIONS_FILE, []);
}

function addPaymentSubmission(submission) {
  const list = getPaymentSubmissions();
  const entry = {
    id: `PAY_SUB_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    token: submission.token || '',
    phone: submission.phone || '',
    accountCode: submission.accountCode || '',
    customerName: submission.customerName || 'Customer',
    amount: parseFloat(submission.amount) || 0,
    utr: String(submission.utr || '').trim(),
    paymentApp: submission.paymentApp || 'UPI',
    voucherId: submission.voucherId || null,
    vchNo: submission.vchNo || '',
    notes: submission.notes || '',
    screenshot: submission.screenshot || null,
    status: 'PENDING_VERIFICATION', // PENDING_VERIFICATION | VERIFIED | REJECTED
    submittedAt: new Date().toISOString(),
    verifiedAt: null,
    verifiedBy: null
  };

  // 1. ACID Unified Persistence in SQLite
  unifiedPersistence.savePaymentSubmissionToDb(entry).catch(err => {
    console.warn('[PassbookRevocation] SQLite save payment submission warning:', err.message);
  });

  list.unshift(entry);
  // Keep latest 500 submissions
  const trimmed = list.slice(0, 500);
  writeJsonFile(SUBMISSIONS_FILE, trimmed);
  return entry;
}

function updateSubmissionStatus(id, status, verifiedBy = 'Merchant') {
  const list = getPaymentSubmissions();
  const item = list.find(s => s.id === id);
  if (!item) return null;

  item.status = status;
  if (status === 'VERIFIED') {
    item.verifiedAt = new Date().toISOString();
    item.verifiedBy = verifiedBy;
  }

  // 1. ACID Unified Persistence in SQLite
  unifiedPersistence.savePaymentSubmissionToDb(item).catch(err => {
    console.warn('[PassbookRevocation] SQLite update payment submission warning:', err.message);
  });

  writeJsonFile(SUBMISSIONS_FILE, list);
  return item;
}

module.exports = {
  isTokenRevoked,
  revokeToken,
  unrevokeToken,
  getRevokedList,
  getPaymentSubmissions,
  addPaymentSubmission,
  updateSubmissionStatus
};
