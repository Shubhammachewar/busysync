'use strict';

const fs = require('fs');
const path = require('path');
const unifiedPersistence = require('./unifiedPersistenceService');

const dataDir = path.join(__dirname, '..', '..', 'data');
if (!fs.existsSync(dataDir)) {
  try { fs.mkdirSync(dataDir, { recursive: true }); } catch {}
}

const CONFIRMATIONS_FILE = path.join(dataDir, 'balance_confirmations.json');

function readConfirmations() {
  try {
    if (fs.existsSync(CONFIRMATIONS_FILE)) {
      const content = fs.readFileSync(CONFIRMATIONS_FILE, 'utf8');
      return JSON.parse(content);
    }
  } catch (err) {
    console.warn('[BalanceConfirmationService] Read notice:', err.message);
  }
  return [];
}

function writeConfirmations(data) {
  try {
    fs.writeFileSync(CONFIRMATIONS_FILE, JSON.stringify(data, null, 2), 'utf8');
    return true;
  } catch (err) {
    console.error('[BalanceConfirmationService] Write error:', err.message);
    return false;
  }
}

function saveConfirmation({
  token,
  phone,
  accountCode,
  customerName,
  status, // 'CONFIRMED' | 'DISPUTED'
  balance,
  signatureDataUrl,
  discrepancyNote,
  financialYearId,
  ipAddress
}) {
  const id = `CONF_${Date.now()}_${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
  const nowIso = new Date().toISOString();

  const entry = {
    id,
    token,
    phone: phone || '',
    accountCode: accountCode || '',
    customerName: customerName || 'Valued Customer',
    status: status || 'CONFIRMED',
    balance: Number(balance) || 0,
    signature: signatureDataUrl || null,
    discrepancyNote: discrepancyNote || '',
    financialYearId: financialYearId || '',
    ipAddress: ipAddress || '',
    confirmedAt: nowIso,
    auditStandard: 'SA 505 External Confirmations'
  };

  // 1. ACID Unified Persistence in SQLite
  unifiedPersistence.saveBalanceConfirmationToDb(entry).catch(err => {
    console.warn('[BalanceConfirmationService] SQLite save warning:', err.message);
  });

  // 2. JSON Mirror for backward-compatibility
  const list = readConfirmations();
  list.unshift(entry);
  writeConfirmations(list);

  return entry;
}

function getConfirmationForCustomer(phone, accountCode) {
  const list = readConfirmations();
  const cleanPhone = String(phone || '').replace(/\D/g, '').slice(-10);
  const cleanAcc = String(accountCode || '').trim();

  return list.find(item => {
    if (cleanAcc && item.accountCode === cleanAcc) return true;
    if (cleanPhone && item.phone && item.phone.includes(cleanPhone)) return true;
    return false;
  }) || null;
}

module.exports = {
  saveConfirmation,
  getConfirmationForCustomer
};

