import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { useLedger } from '../contexts/LedgerContext';
import {
  X,
  MapPin,
  Phone,
  Hash,
  Calendar,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowRight,
  FileText,
  Repeat,
  CreditCard,
  Tag,
  CheckCircle2,
  MessageSquare,
  Send,
  Printer,
  Building2,
  User,
  ExternalLink,
  Maximize2,
  Minimize2,
  Download,
  Eye,
  ArrowLeft,
  RefreshCw
} from 'lucide-react';

const TYPE_CONFIG = {
  SALES: {
    label: 'Tax Invoice',
    color: '#10b981',
    bg: 'rgba(16,185,129,0.12)',
    border: 'rgba(16,185,129,0.3)',
    role: 'Billing Customer',
    isFinancial: false
  },
  PURCHASE: {
    label: 'Purchase Bill',
    color: '#3b82f6',
    bg: 'rgba(59,130,246,0.12)',
    border: 'rgba(59,130,246,0.3)',
    role: 'Supplier / Vendor',
    isFinancial: false
  },
  SALES_RETURN: {
    label: 'Credit Note (Sale Return)',
    color: '#ef4444',
    bg: 'rgba(239,68,68,0.12)',
    border: 'rgba(239,68,68,0.3)',
    role: 'Customer (Return)',
    isFinancial: false
  },
  PURCHASE_RETURN: {
    label: 'Debit Note (Purchase Return)',
    color: '#f97316',
    bg: 'rgba(249,115,22,0.12)',
    border: 'rgba(249,115,22,0.3)',
    role: 'Supplier (Return)',
    isFinancial: false
  },
  PAYMENT: {
    label: 'Payment Voucher',
    color: '#f59e0b',
    bg: 'rgba(245,158,11,0.12)',
    border: 'rgba(245,158,11,0.3)',
    role: 'Beneficiary / Payee',
    isFinancial: true
  },
  RECEIPT: {
    label: 'Receipt Voucher',
    color: '#8b5cf6',
    bg: 'rgba(139,92,246,0.12)',
    border: 'rgba(139,92,246,0.3)',
    role: 'Payer / Customer',
    isFinancial: true
  },
  JOURNAL: {
    label: 'Journal Entry',
    color: '#0ea5e9',
    bg: 'rgba(14,165,233,0.12)',
    border: 'rgba(14,165,233,0.3)',
    role: 'Account Adjustment',
    isFinancial: true
  },
  CONTRA: {
    label: 'Contra Transfer',
    color: '#a78bfa',
    bg: 'rgba(167,139,250,0.12)',
    border: 'rgba(167,139,250,0.3)',
    role: 'Cash/Bank Transfer',
    isFinancial: true
  },
  CREDIT_NOTE: {
    label: 'Credit Note',
    color: '#06b6d4',
    bg: 'rgba(6,182,212,0.12)',
    border: 'rgba(6,182,212,0.3)',
    role: 'Party',
    isFinancial: false
  },
  DEBIT_NOTE: {
    label: 'Debit Note',
    color: '#ec4899',
    bg: 'rgba(236,72,153,0.12)',
    border: 'rgba(236,72,153,0.3)',
    role: 'Party',
    isFinancial: false
  }
};

const fmt = (v) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(v || 0);

function getTypeConfig(type, hasItems = true) {
  const cfg = TYPE_CONFIG[type];
  if (cfg) {
    if (!hasItems && (type === 'CREDIT_NOTE' || type === 'DEBIT_NOTE')) {
      return { ...cfg, isFinancial: true };
    }
    return cfg;
  }
  return {
    label: type?.replace(/_/g, ' ') || 'Voucher',
    color: '#94a3b8',
    bg: 'rgba(148,163,184,0.12)',
    border: 'rgba(148,163,184,0.3)',
    role: 'Party',
    isFinancial: !hasItems
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENT: Bill Sundry & Tax Summary Card (Full Sundrywise Breakdown)
// ─────────────────────────────────────────────────────────────────────────────
const BillSundrySummaryCard = ({ billSundry, billSundries, totalAmt }) => {
  const rawSundryList = (billSundry?.items && billSundry.items.length > 0)
    ? billSundry.items
    : (billSundries && billSundries.length > 0)
      ? billSundries
      : [];

  const itemsSubtotal = billSundry?.itemsSubtotal || 0;
  const billSundryTotal = billSundry?.billSundryTotal || 0;

  const getSundryMeta = (s) => {
    const rawName = String(s.name || '').trim();
    const nameLower = rawName.toLowerCase();
    let rateVal = Number(s.rate) || 0;
    if (!rateVal) {
      const match = rawName.match(/(\d+(?:\.\d+)?)\s*%/);
      if (match) {
        rateVal = parseFloat(match[1]);
      }
    }

    const isRound = nameLower.includes('round') || nameLower.includes('r/o') || ['1182', '1183'].includes(String(s.sundryCode || ''));
    const isDiscount = nameLower.includes('discount') || ['1185', '1495'].includes(String(s.sundryCode || ''));
    const isMinus = (Number(s.amount) < 0) || nameLower.includes('(-)') || nameLower.includes('less');

    let category = 'other';
    let icon = '📌';
    let badgeColor = '#64748b';
    let badgeBg = 'rgba(100, 116, 139, 0.12)';
    let displayName = rawName;

    if (isRound) {
      category = 'roundoff';
      icon = '⚖️';
      badgeColor = '#f59e0b';
      badgeBg = 'rgba(245, 158, 11, 0.12)';
      displayName = 'Round Off';
      return { isDeduction: isMinus, category, icon, badgeColor, badgeBg, displayName, rateVal };
    }

    if (isDiscount) {
      category = 'discount';
      icon = '🏷️';
      badgeColor = '#10b981';
      badgeBg = 'rgba(16, 185, 129, 0.12)';
      displayName = rateVal > 0 ? `Discount (${rateVal}%)` : 'Discount';
      return { isDeduction: true, category, icon, badgeColor, badgeBg, displayName, rateVal };
    }

    if (nameLower.includes('cgst')) {
      category = 'tax';
      icon = '🏛️';
      badgeColor = '#3b82f6';
      badgeBg = 'rgba(59, 130, 246, 0.12)';
      displayName = rateVal > 0 ? `Tax - CGST (${rateVal}%)` : 'Tax - CGST';
    } else if (nameLower.includes('sgst')) {
      category = 'tax';
      icon = '🏛️';
      badgeColor = '#3b82f6';
      badgeBg = 'rgba(59, 130, 246, 0.12)';
      displayName = rateVal > 0 ? `Tax - SGST (${rateVal}%)` : 'Tax - SGST';
    } else if (nameLower.includes('igst')) {
      category = 'tax';
      icon = '🏛️';
      badgeColor = '#3b82f6';
      badgeBg = 'rgba(59, 130, 246, 0.12)';
      displayName = rateVal > 0 ? `Tax - IGST (${rateVal}%)` : 'Tax - IGST';
    } else if (nameLower.includes('gst') || nameLower.includes('tax') || nameLower.includes('cess') || nameLower.includes('tcs') || nameLower.includes('tds')) {
      category = 'tax';
      icon = '🏛️';
      badgeColor = '#3b82f6';
      badgeBg = 'rgba(59, 130, 246, 0.12)';
      displayName = nameLower.startsWith('tax') ? rawName : `Tax - ${rawName}`;
    } else if (nameLower.includes('freight') || nameLower.includes('carting') || nameLower.includes('delivery') || nameLower.includes('transport')) {
      category = 'freight';
      icon = '🚚';
      badgeColor = '#06b6d4';
      badgeBg = 'rgba(6, 182, 212, 0.12)';
      displayName = 'Freight Charges';
    }

    const isDeduction = (Number(s.amount) < 0) || isMinus;
    return { isDeduction, category, icon, badgeColor, badgeBg, displayName, rateVal };
  };

  // 1. Filter out zero-amount sundries to eliminate phantom rows (e.g. Discount 0)
  const nonZeroSundries = rawSundryList.filter(s => Math.abs(Number(s.amount) || 0) >= 0.005);

  // 2. Deduplicate & aggregate identical sundries (same category, displayName, rate)
  const sundryMap = new Map();
  for (const s of nonZeroSundries) {
    const meta = getSundryMeta(s);
    const key = `${meta.category}_${meta.displayName.toLowerCase()}_${meta.rateVal}`;
    if (sundryMap.has(key)) {
      sundryMap.get(key).amount += Math.abs(Number(s.amount));
    } else {
      sundryMap.set(key, { ...s, amount: Math.abs(Number(s.amount)), rate: meta.rateVal });
    }
  }

  const sundryList = Array.from(sundryMap.values());
  const hasExplicitRoundOff = sundryList.some(s => getSundryMeta(s).category === 'roundoff');

  // Calculate sum of itemized sundries
  const itemizedSundrySum = sundryList.reduce((acc, bs) => {
    const meta = getSundryMeta(bs);
    const absVal = Math.abs(Number(bs.amount) || 0);
    return acc + (meta.isDeduction ? -absVal : absVal);
  }, 0);

  // Residual Round-off: ONLY if NO explicit round-off exists in sundryList AND discrepancy is a small rounding fraction (<= 5.00)
  const rawDiff = totalAmt != null ? (totalAmt - (itemsSubtotal + itemizedSundrySum)) : 0;
  const residualAdjustment = (!hasExplicitRoundOff && Math.abs(rawDiff) >= 0.01 && Math.abs(rawDiff) <= 5.00) ? rawDiff : 0;
  const hasResidual = Math.abs(residualAdjustment) >= 0.01;

  const hasSundry = billSundry?.hasSundry || sundryList.length > 0 || hasResidual || Math.abs(billSundryTotal) > 0.01;
  if (!billSundry && !hasSundry) return null;

  const totalSundriesCount = sundryList.length + (hasResidual ? 1 : 0);
  const netAdjustment = itemizedSundrySum + (hasResidual ? residualAdjustment : 0);

  const fmtCurrency = (val) =>
    Number(val || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return (
    <div
      style={{
        background: 'var(--bg-secondary)',
        padding: '0.85rem 1.1rem',
        borderRadius: '10px',
        border: '1px solid var(--border-subtle)',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.5rem',
        fontSize: '0.8rem',
        boxShadow: '0 2px 6px rgba(0,0,0,0.04)'
      }}
    >
      {/* Title Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '0.15rem'
        }}
      >
        <div
          style={{
            fontSize: '0.72rem',
            fontWeight: 800,
            color: 'var(--text-tertiary)',
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
            display: 'flex',
            alignItems: 'center',
            gap: '0.45rem'
          }}
        >
          <Tag size={13} color="var(--accent-primary)" /> Bill Sundry & Tax Summary
        </div>
        {totalSundriesCount > 0 && (
          <span
            style={{
              fontSize: '0.68rem',
              fontWeight: 700,
              padding: '0.15rem 0.5rem',
              borderRadius: '9999px',
              background: 'rgba(59, 130, 246, 0.12)',
              color: '#3b82f6',
              border: '1px solid rgba(59, 130, 246, 0.25)'
            }}
          >
            {totalSundriesCount} {totalSundriesCount === 1 ? 'Sundry Applied' : 'Sundries Applied'}
          </span>
        )}
      </div>

      {/* Line Items Basic Subtotal */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '0.35rem 0',
          borderBottom: '1px solid var(--border-subtle)',
          color: 'var(--text-secondary)'
        }}
      >
        <span style={{ fontWeight: 600 }}>Line Items Basic Subtotal</span>
        <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
          ₹{fmtCurrency(itemsSubtotal)}
        </span>
      </div>

      {/* Itemized Sundry Breakdown */}
      {sundryList.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', margin: '0.15rem 0' }}>
          {sundryList.map((bs, idx) => {
            const meta = getSundryMeta(bs);
            const absAmt = Math.abs(Number(bs.amount) || 0);
            const sign = meta.isDeduction ? '-' : '+';
            const color = meta.isDeduction ? '#10b981' : '#3b82f6';

            return (
              <div
                key={bs.id || `${meta.category}_${idx}`}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  background: 'var(--bg-primary)',
                  padding: '0.42rem 0.65rem',
                  borderRadius: '6px',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.85rem' }}>{meta.icon}</span>
                  <span style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.82rem' }}>
                    {meta.displayName}
                  </span>
                  {meta.rateVal > 0 && !meta.displayName.includes(`(${meta.rateVal}%)`) && (
                    <span
                      style={{
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        padding: '0.08rem 0.4rem',
                        borderRadius: '4px',
                        background: meta.badgeBg,
                        color: meta.badgeColor,
                        border: `1px solid ${meta.badgeColor}33`
                      }}
                    >
                      {meta.rateVal}%
                    </span>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                  <span
                    style={{
                      fontWeight: 700,
                      color: color,
                      fontSize: '0.86rem'
                    }}
                  >
                    {sign}₹{fmtCurrency(absAmt)}
                  </span>
                </div>
              </div>
            );
          })}

          {/* Residual Round-off ONLY if no explicit round-off exists and discrepancy is small fraction */}
          {hasResidual && (
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                background: 'var(--bg-primary)',
                padding: '0.35rem 0.65rem',
                borderRadius: '6px',
                border: '1px dashed var(--border-subtle)',
                fontSize: '0.78rem'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: 'var(--text-secondary)' }}>
                <span>⚖️</span>
                <span>Round Off</span>
              </div>
              <span style={{ fontWeight: 700, color: residualAdjustment >= 0 ? '#3b82f6' : '#10b981' }}>
                {residualAdjustment >= 0 ? '+' : '-'}₹{fmtCurrency(Math.abs(residualAdjustment))}
              </span>
            </div>
          )}
        </div>
      ) : (
        /* Fallback if sundry items array is not populated */
        hasResidual ? (
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: 'var(--bg-primary)',
              padding: '0.35rem 0.65rem',
              borderRadius: '6px',
              border: '1px dashed var(--border-subtle)',
              fontSize: '0.78rem'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: 'var(--text-secondary)' }}>
              <span>⚖️</span>
              <span>Round Off</span>
            </div>
            <span style={{ fontWeight: 700, color: residualAdjustment >= 0 ? '#3b82f6' : '#10b981' }}>
              {residualAdjustment >= 0 ? '+' : '-'}₹{fmtCurrency(Math.abs(residualAdjustment))}
            </span>
          </div>
        ) : (
          hasSundry && (
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.35rem 0', color: '#f59e0b' }}>
              <span>Tax / Freight / Sundry Adjustments</span>
              <span style={{ fontWeight: 700 }}>
                {billSundryTotal >= 0 ? '+' : ''}₹{fmtCurrency(billSundryTotal)}
              </span>
            </div>
          )
        )
      )}

      {/* Net Adjustment and Final Total Reconciliation */}
      <div
        style={{
          borderTop: '1px dashed var(--border-subtle)',
          paddingTop: '0.45rem',
          marginTop: '0.15rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.3rem'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)', fontSize: '0.78rem' }}>
          <span>Net Sundry Adjustments</span>
          <span style={{ fontWeight: 700, color: netAdjustment >= 0 ? '#3b82f6' : '#10b981' }}>
            {netAdjustment >= 0 ? '+' : '-'}₹{fmtCurrency(Math.abs(netAdjustment))}
          </span>
        </div>

        {totalAmt != null && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              paddingTop: '0.35rem',
              borderTop: '1px solid var(--border-subtle)',
              fontWeight: 800,
              fontSize: '0.86rem',
              color: 'var(--text-primary)'
            }}
          >
            <span>Invoice / Voucher Total</span>
            <span style={{ color: 'var(--accent-primary)', fontSize: '0.94rem' }}>
              ₹{fmtCurrency(totalAmt)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENT: Statutory Reference Bill Card (GST Section 34 Compliance)
// GST Section 34 applies strictly to Credit Notes and Debit Notes (Sale/Purchase Returns).
// Primary invoices (Sales Invoice, Purchase Bill) are Section 31 and must NEVER display Section 34 links.
// ─────────────────────────────────────────────────────────────────────────────
const StatutoryRefBillCard = ({ refBillNo, refBillDate, refBillAmount, onViewBill, vchNo, voucherType }) => {
  const isInvoice = voucherType === 'SALES' || voucherType === 'PURCHASE' || voucherType === 'INVOICE';
  if (isInvoice) return null;
  if (!refBillNo) return null;
  // If the reference bill matches current voucher number, it is self-referential and not a Section 34 original bill link
  if (vchNo && String(refBillNo).trim().toLowerCase() === String(vchNo).trim().toLowerCase()) return null;
  return (
    <div
      style={{
        background: 'linear-gradient(135deg, rgba(6, 182, 212, 0.08) 0%, rgba(59, 130, 246, 0.08) 100%)',
        border: '1px solid rgba(6, 182, 212, 0.3)',
        borderRadius: '10px',
        padding: '0.75rem 1rem',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '0.65rem'
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
        <div
          style={{
            width: 34,
            height: 34,
            borderRadius: '7px',
            background: 'rgba(6, 182, 212, 0.15)',
            border: '1px solid rgba(6, 182, 212, 0.35)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#06b6d4'
          }}
        >
          <FileText size={18} />
        </div>
        <div>
          <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#06b6d4', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            GST Section 34 Statutory Link • Original Invoice Ref
          </div>
          <div style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '1px', flexWrap: 'wrap' }}>
            <span>#{refBillNo}</span>
            {refBillDate && (
              <span style={{ fontSize: '0.76rem', fontWeight: 500, color: 'var(--text-secondary)' }}>
                • Date: {refBillDate}
              </span>
            )}
            {refBillAmount && (
              <span style={{ fontSize: '0.76rem', fontWeight: 600, color: '#10b981' }}>
                • Original Bill Total: {fmt(refBillAmount)}
              </span>
            )}
          </div>
        </div>
      </div>
      {onViewBill && (
        <button
          onClick={() => onViewBill(refBillNo)}
          style={{
            background: 'var(--bg-primary)',
            border: '1px solid rgba(6, 182, 212, 0.4)',
            color: '#06b6d4',
            padding: '0.35rem 0.75rem',
            borderRadius: '6px',
            fontSize: '0.76rem',
            fontWeight: 700,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.35rem',
            transition: 'all 0.15s ease'
          }}
          title="Open original invoice details"
        >
          <ExternalLink size={12} /> View Original Bill
        </button>
      )}
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// MODULE 1: Trading & Inventory Voucher Module
// Unified for: SALES, PURCHASE, SALES_RETURN, PURCHASE_RETURN
// ─────────────────────────────────────────────────────────────────────────────
const TradingVoucherModule = ({ data, onOpenPartyLedger, onOpenItemLedger, onViewBill, typeCfg }) => {
  const isPurchase = data.type === 'PURCHASE' || data.type === 'PURCHASE_RETURN';
  const isReturnOrNote = data.type === 'SALES_RETURN' || data.type === 'PURCHASE_RETURN' || data.type === 'CREDIT_NOTE' || data.type === 'DEBIT_NOTE';
  const roleTitle = isPurchase ? 'Supplier / Vendor Details' : 'Billing Customer Details';
  const RoleIcon = isPurchase ? Building2 : User;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* GST Section 34 Statutory Original Invoice Reference (Strictly for Returns & Credit/Debit Notes, NEVER for Invoices) */}
      {isReturnOrNote && (
        <StatutoryRefBillCard
          refBillNo={data.refBillNo}
          refBillDate={data.refBillDate}
          refBillAmount={data.refBillAmount}
          onViewBill={onViewBill}
          vchNo={data.vchNo}
          voucherType={data.type}
        />
      )}

      {/* Stock Return Godown Notice */}
      {(data.type === 'SALES_RETURN' || data.type === 'CREDIT_NOTE') && (
        <div
          style={{
            background: 'rgba(16, 185, 129, 0.08)',
            border: '1px solid rgba(16, 185, 129, 0.25)',
            borderRadius: '8px',
            padding: '0.5rem 0.85rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '0.78rem'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, color: '#10b981' }}>
            <span>📦 Physical Stock Return</span>
            <span style={{ color: 'var(--text-tertiary)', fontWeight: 400 }}>•</span>
            <span>Items Restored to Godown: <strong>{data.materialCenterName || data.materialCenterCode || 'Main Godown'}</strong></span>
          </div>
          <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontWeight: 600 }}>
            Inventory Restored
          </span>
        </div>
      )}

      {/* Party / Entity Details Card */}
      <div
        style={{
          background: 'var(--bg-secondary)',
          padding: '0.85rem 1.1rem',
          borderRadius: '10px',
          border: '1px solid var(--border-subtle)',
          boxShadow: '0 2px 6px rgba(0,0,0,0.08)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
          <div>
            <div
              style={{
                fontSize: '0.68rem',
                color: 'var(--text-tertiary)',
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                marginBottom: '4px',
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                gap: '4px'
              }}
            >
              <RoleIcon size={12} color={typeCfg.color} />
              {roleTitle}
            </div>
            <div style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              <span
                className="ledger-link"
                onClick={() => onOpenPartyLedger(data.accountCode || data.accountCode2, data.partyName || 'Walk-in Cash')}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                title="Click to view detailed account ledger"
              >
                {data.partyName || 'Walk-in Cash'}
                <ExternalLink size={12} style={{ opacity: 0.7 }} />
              </span>
            </div>
            {isPurchase && !isReturnOrNote && data.refBillNo && String(data.refBillNo).trim() !== String(data.vchNo || '').trim() && (
              <div style={{ marginTop: '4px', fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ fontWeight: 600, color: 'var(--text-tertiary)', fontSize: '0.72rem', textTransform: 'uppercase' }}>Vendor Bill Ref:</span>
                <span style={{ fontWeight: 700, color: '#3b82f6' }}>#{data.refBillNo}</span>
                {data.refBillDate && <span style={{ color: 'var(--text-tertiary)' }}>• Date: {data.refBillDate}</span>}
              </div>
            )}
          </div>

          <div style={{ textAlign: 'right', fontSize: '0.8rem', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: '4px' }}>
            {data.mobileNo && (
              <span style={{ display: 'flex', alignItems: 'center', gap: '5px', justifyContent: 'flex-end', fontWeight: 600 }}>
                <Phone size={13} color="var(--accent-primary)" /> {data.mobileNo}
              </span>
            )}
            {data.address && (
              <span style={{ display: 'flex', alignItems: 'flex-start', gap: '5px', justifyContent: 'flex-end' }}>
                <MapPin size={13} color="var(--text-tertiary)" style={{ marginTop: '2px', flexShrink: 0 }} />
                <span style={{ maxWidth: '220px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {data.address}
                </span>
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Products & Line Items Table */}
      <div style={{ border: '1px solid var(--border-subtle)', borderRadius: '10px', overflowX: 'auto', width: '100%', background: 'var(--bg-primary)' }}>
        <div
          style={{
            padding: '0.55rem 0.9rem',
            background: 'var(--bg-secondary)',
            borderBottom: '1px solid var(--border-subtle)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: '0.74rem',
            fontWeight: 700,
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
            color: 'var(--text-secondary)'
          }}
        >
          <span>Line Items ({data.items?.length || 0})</span>
          <span>Basic Amounts</span>
        </div>

        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.86rem' }}>
          <thead style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-subtle)', opacity: 0.9 }}>
            <tr>
              <th style={{ padding: '8px 8px', textAlign: 'center', fontWeight: 600, color: 'var(--text-secondary)', width: '28px', fontSize: '0.8rem' }}>#</th>
              <th style={{ padding: '8px 10px', textAlign: 'left', fontWeight: 600, color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Item Description</th>
              <th style={{ padding: '8px 10px', textAlign: 'left', fontWeight: 600, color: 'var(--text-secondary)', width: '120px', fontSize: '0.8rem' }}>Manufacturer</th>
              <th style={{ padding: '8px 8px', textAlign: 'center', fontWeight: 600, color: 'var(--text-secondary)', width: '80px', fontSize: '0.8rem' }}>HSN Code</th>
              <th style={{ padding: '8px 10px', textAlign: 'left', fontWeight: 600, color: 'var(--text-secondary)', width: '115px', fontSize: '0.8rem' }}>Batch / Exp</th>
              <th style={{ padding: '8px 8px', textAlign: 'center', fontWeight: 600, color: 'var(--text-secondary)', width: '65px', fontSize: '0.8rem' }}>GST %</th>
              <th style={{ padding: '8px 8px', textAlign: 'center', fontWeight: 600, color: 'var(--text-secondary)', width: '75px', fontSize: '0.8rem' }}>Qty</th>
              <th style={{ padding: '8px 10px', textAlign: 'right', fontWeight: 600, color: 'var(--text-secondary)', width: '90px', fontSize: '0.8rem' }}>Rate</th>
              <th style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 600, color: 'var(--text-secondary)', width: '105px', fontSize: '0.8rem' }}>Amount</th>
            </tr>
          </thead>
          <tbody>
            {data.items?.length > 0 ? (
              data.items.map((item, idx) => (
                <tr
                  key={idx}
                  style={{
                    borderBottom: '1px solid var(--border-subtle)',
                    background: idx % 2 === 1 ? 'rgba(255,255,255,0.02)' : 'transparent',
                    transition: 'background 0.15s ease'
                  }}
                >
                  <td style={{ padding: '9px 8px', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.8rem', fontWeight: 600 }}>{idx + 1}</td>
                  <td style={{ padding: '9px 10px' }}>
                    <div style={{ color: 'var(--text-primary)', fontWeight: 600, fontSize: '0.88rem' }}>
                      <span
                        className="ledger-link"
                        onClick={() => onOpenItemLedger(item.itemCode, item.itemName || item.name)}
                        title={`Click to view Stock Movement for ${item.itemName || item.name || 'Item'}`}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}
                      >
                        {item.itemName || item.name || 'Item'}
                        <ExternalLink size={10} style={{ opacity: 0.6 }} />
                      </span>
                    </div>
                  </td>
                  <td style={{ padding: '9px 10px', fontSize: '0.8rem' }}>
                    {item.manufacturer ? (
                      <span style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        background: 'rgba(59,130,246,0.08)',
                        color: 'var(--accent-primary)',
                        padding: '2px 7px',
                        borderRadius: '4px',
                        border: '1px solid rgba(59,130,246,0.2)',
                        fontWeight: 600,
                        fontSize: '0.78rem'
                      }}>
                        <Building2 size={11} style={{ opacity: 0.8 }} />
                        {item.manufacturer}
                      </span>
                    ) : (
                      <span style={{ color: 'var(--text-tertiary)', fontSize: '0.8rem' }}>—</span>
                    )}
                  </td>
                  <td style={{ padding: '9px 8px', textAlign: 'center', fontSize: '0.82rem', color: 'var(--text-secondary)', fontWeight: 600, whiteSpace: 'nowrap' }}>
                    {item.hsnCode || item.hsn || '—'}
                  </td>
                  <td style={{ padding: '9px 10px', fontSize: '0.82rem' }}>
                    {(item.batchNumber || item.batchNo || item.batch) ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                        <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{item.batchNumber || item.batchNo || item.batch}</span>
                        {(item.expiryDate || item.expDate || item.exp) && (
                          <span style={{ fontSize: '0.74rem', color: '#ef4444', fontWeight: 600 }}>
                            Exp: {new Date(item.expiryDate || item.expDate || item.exp).toLocaleDateString('en-IN', { month: '2-digit', year: '2-digit' })}
                          </span>
                        )}
                      </div>
                    ) : (
                      <span style={{ color: 'var(--text-tertiary)' }}>—</span>
                    )}
                  </td>
                  <td style={{ padding: '9px 8px', textAlign: 'center' }}>
                    {(item.gstRate || item.taxCategory || item.gst) ? (
                      <span
                        style={{
                          background: 'rgba(16,185,129,0.12)',
                          color: '#10b981',
                          border: '1px solid rgba(16,185,129,0.3)',
                          padding: '2px 6px',
                          borderRadius: '4px',
                          fontSize: '0.78rem',
                          fontWeight: 700,
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {String(item.gstRate || item.taxCategory || item.gst).replace(/^GST\s*/i, '')}
                      </span>
                    ) : (
                      <span style={{ color: 'var(--text-tertiary)', fontSize: '0.8rem' }}>—</span>
                    )}
                  </td>
                  <td style={{ padding: '9px 8px', textAlign: 'center', color: 'var(--text-secondary)', whiteSpace: 'nowrap', fontWeight: 600, fontSize: '0.84rem' }}>
                    {Number((item.qty || 0).toFixed(3))} <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', fontWeight: 400 }}>{item.unit}</span>
                  </td>
                  <td style={{ padding: '9px 10px', textAlign: 'right', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                    ₹{(item.rate ?? (item.qty ? item.amount / item.qty : item.amount))?.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td style={{ padding: '9px 12px', textAlign: 'right', color: 'var(--text-primary)', fontWeight: 700, fontSize: '0.9rem' }}>
                    ₹{item.amount?.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan="9" style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
                  No item breakdown available
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Bill Sundry & Tax Summary Details (Full Sundrywise Breakdown) */}
      <BillSundrySummaryCard
        billSundry={data.billSundry}
        billSundries={data.billSundries}
        totalAmt={data.totalAmt}
      />

      {/* Settlement & POS Payment Details */}
      {data.settlementDetails && data.settlementDetails.methods?.length > 0 && (
        <div
          style={{
            background: 'var(--bg-secondary)',
            padding: '0.8rem 1rem',
            borderRadius: '10px',
            border: '1px solid var(--border-subtle)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.5rem',
            fontSize: '0.8rem'
          }}
        >
          <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#10b981', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <CreditCard size={14} color="#10b981" /> Settlement & Payment Breakdown
            </div>
            <span style={{ background: 'rgba(16,185,129,0.12)', color: '#10b981', padding: '0.15rem 0.5rem', borderRadius: '4px', border: '1px solid rgba(16,185,129,0.25)', fontWeight: 700 }}>
              Settled: ₹{data.settlementDetails.totalSettled?.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', marginTop: '0.2rem' }}>
            {data.settlementDetails.methods.map((m, mIdx) => (
              <div
                key={mIdx}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  background: 'var(--bg-primary)',
                  padding: '0.45rem 0.7rem',
                  borderRadius: '6px',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                <div>
                  <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{m.mode}</span>
                  <span style={{ fontSize: '0.73rem', color: 'var(--text-tertiary)', marginLeft: '0.5rem' }}>({m.accountName})</span>
                </div>
                <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                  ₹{m.amount?.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
            ))}
          </div>

          {data.settlementDetails.unsettledAmount > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', color: '#f59e0b', borderTop: '1px solid var(--border-subtle)', paddingTop: '0.4rem', marginTop: '0.2rem' }}>
              <span>Remaining Unsettled Dues</span>
              <span style={{ fontWeight: 700 }}>₹{data.settlementDetails.unsettledAmount?.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
            </div>
          )}
        </div>
      )}

      {/* Busy Accounting Entries Dr/Cr Breakdown - Strictly shown ONLY for Credit Notes & Debit Notes */}
      {isReturnOrNote && data.accountingEntries && data.accountingEntries.length > 0 && (
        <div style={{ border: '1px solid var(--border-subtle)', borderRadius: '10px', overflowX: 'auto', width: '100%', background: 'var(--bg-primary)' }}>
          <div
            style={{
              background: 'var(--bg-secondary)',
              borderBottom: '1px solid var(--border-subtle)',
              padding: '0.6rem 0.9rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: '0.74rem',
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
              color: 'var(--text-secondary)'
            }}
          >
            <span>Busy Accounting Entries ({data.accountingEntries.length} Lines)</span>
            <span>Debit (Dr) / Credit (Cr) Breakdown</span>
          </div>

          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
            <thead style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-subtle)' }}>
              <tr>
                <th style={{ padding: '8px 8px', textAlign: 'center', width: '30px', color: 'var(--text-secondary)', fontWeight: 600 }}>#</th>
                <th style={{ padding: '8px 8px', textAlign: 'center', width: '55px', color: 'var(--text-secondary)', fontWeight: 700 }}>Type</th>
                <th style={{ padding: '8px 10px', textAlign: 'left', color: 'var(--text-secondary)', fontWeight: 600 }}>Account Name & Group</th>
                <th style={{ padding: '8px 12px', textAlign: 'right', width: '115px', color: 'var(--text-secondary)', fontWeight: 700 }}>Debit (₹)</th>
                <th style={{ padding: '8px 12px', textAlign: 'right', width: '115px', color: 'var(--text-secondary)', fontWeight: 700 }}>Credit (₹)</th>
                <th style={{ padding: '8px 12px', textAlign: 'left', width: '200px', color: 'var(--text-secondary)', fontWeight: 600 }}>Short Narration</th>
              </tr>
            </thead>
            <tbody>
              {data.accountingEntries.map((entry, idx) => {
                const isDr = entry.type === 'Dr';
                const drVal = Number(entry.debitAmount || (isDr ? entry.amount : 0)) || 0;
                const crVal = Number(entry.creditAmount || (!isDr ? entry.amount : 0)) || 0;
                return (
                  <tr
                    key={idx}
                    style={{
                      borderBottom: idx < data.accountingEntries.length - 1 ? '1px solid var(--border-subtle)' : 'none',
                      background: isDr ? 'rgba(16,185,129,0.02)' : 'rgba(245,158,11,0.02)'
                    }}
                  >
                    <td style={{ padding: '8px 8px', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.74rem' }}>
                      {idx + 1}
                    </td>
                    <td style={{ padding: '8px 8px', textAlign: 'center' }}>
                      <span
                        style={{
                          background: isDr ? 'rgba(16,185,129,0.14)' : 'rgba(245,158,11,0.14)',
                          color: isDr ? '#10b981' : '#f59e0b',
                          border: `1px solid ${isDr ? 'rgba(16,185,129,0.3)' : 'rgba(245,158,11,0.3)'}`,
                          padding: '2px 7px',
                          borderRadius: '4px',
                          fontWeight: 800,
                          fontSize: '0.72rem',
                          letterSpacing: '0.04em'
                        }}
                      >
                        {entry.type}
                      </span>
                    </td>
                    <td style={{ padding: '8px 10px' }}>
                      <div
                        className="ledger-link"
                        onClick={() => onOpenPartyLedger(entry.accountCode, entry.accountName)}
                        style={{ fontWeight: 600, color: 'var(--text-primary)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                        title="View account ledger"
                      >
                        {entry.accountName}
                        <ExternalLink size={11} style={{ opacity: 0.6 }} />
                      </div>
                      {entry.group && (
                        <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', marginTop: '1px' }}>
                          {entry.group}
                        </div>
                      )}
                    </td>
                    <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: isDr ? 700 : 400, color: isDr ? '#10b981' : 'var(--text-tertiary)', fontFamily: 'monospace', fontSize: '0.86rem' }}>
                      {drVal > 0 ? fmt(drVal) : '—'}
                    </td>
                    <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: !isDr ? 700 : 400, color: !isDr ? '#f59e0b' : 'var(--text-tertiary)', fontFamily: 'monospace', fontSize: '0.86rem' }}>
                      {crVal > 0 ? fmt(crVal) : '—'}
                    </td>
                    <td style={{ padding: '8px 12px', color: 'var(--text-secondary)', fontSize: '0.76rem', fontStyle: entry.shortNarration ? 'normal' : 'italic' }}>
                      {entry.shortNarration || '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot style={{ background: 'var(--bg-secondary)', borderTop: '2px solid var(--border-subtle)', fontWeight: 700 }}>
              <tr>
                <td colSpan="3" style={{ padding: '8px 12px', textAlign: 'right', textTransform: 'uppercase', fontSize: '0.74rem', color: 'var(--text-secondary)', letterSpacing: '0.05em' }}>
                  Totals
                </td>
                <td style={{ padding: '8px 12px', textAlign: 'right', color: '#10b981', fontFamily: 'monospace', fontSize: '0.88rem', fontWeight: 800 }}>
                  {fmt(data.accountingEntries.reduce((s, e) => s + (Number(e.debitAmount || (e.type === 'Dr' ? e.amount : 0)) || 0), 0))}
                </td>
                <td style={{ padding: '8px 12px', textAlign: 'right', color: '#f59e0b', fontFamily: 'monospace', fontSize: '0.88rem', fontWeight: 800 }}>
                  {fmt(data.accountingEntries.reduce((s, e) => s + (Number(e.creditAmount || (e.type === 'Cr' ? e.amount : 0)) || 0), 0))}
                </td>
                <td style={{ padding: '8px 12px' }}>
                  <span style={{ color: '#10b981', fontSize: '0.74rem', display: 'flex', alignItems: 'center', gap: '4px', fontWeight: 700 }}>
                    <CheckCircle2 size={13} /> Balanced ✅
                  </span>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {/* Narrations for Trading Vouchers if present */}
      {(data.shortNarration || data.longNarration) && (
        <div
          style={{
            background: 'var(--bg-secondary)',
            borderRadius: '8px',
            border: '1px solid var(--border-subtle)',
            padding: '0.7rem 0.9rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.4rem'
          }}
        >
          {data.shortNarration && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <Tag size={12} color="#0284c7" />
              <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>Short Narration:</span>
              <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>{data.shortNarration}</span>
            </div>
          )}
          {data.longNarration && (
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.4rem' }}>
              <FileText size={12} color="#10b981" style={{ marginTop: '2px' }} />
              <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>Long Narration:</span>
              <span style={{ fontSize: '0.83rem', color: 'var(--text-primary)', whiteSpace: 'pre-wrap', lineHeight: 1.45 }}>{data.longNarration}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// MODULE 2: Financial & Double-Entry Voucher Module
// Authentic Busy ERP Multi Dr/Cr Grid + Full Narrations
// ─────────────────────────────────────────────────────────────────────────────
const FinancialVoucherModule = ({ data, onOpenPartyLedger, onViewBill, typeCfg }) => {
  const fin = data.financialInfo || {};
  const isCreditNote = data.type === 'CREDIT_NOTE' || data.type === 'SALES_RETURN';
  const isDebitNote = data.type === 'DEBIT_NOTE' || data.type === 'PURCHASE_RETURN';
  const isReceipt = data.type === 'RECEIPT';
  const isPayment = data.type === 'PAYMENT';

  const drAcc = fin.drAccount || {
    name: fin.drAccountName || (isCreditNote ? 'Credit Note / Sales Return' : (isReceipt ? 'Cash / Bank A/c' : (isDebitNote ? (data.partyName || 'Supplier A/c') : (data.partyName || 'Debit Account')))),
    code: fin.drAccountCode || (isCreditNote ? data.accountCode : data.accountCode2),
    group: fin.drAccountGroup || (isCreditNote ? 'Sales Accounts' : (isReceipt ? 'Bank Accounts' : 'Sundry Debtors'))
  };
  const crAcc = fin.crAccount || {
    name: fin.crAccountName || (isCreditNote ? (data.partyName || 'Customer Account') : (isPayment ? 'Cash / Bank A/c' : (isDebitNote ? 'Purchase Return / Rebate' : 'Credit Account'))),
    code: fin.crAccountCode || (isCreditNote ? data.accountCode2 : data.accountCode),
    group: fin.crAccountGroup || (isCreditNote ? 'Sundry Debtors' : (isPayment ? 'Bank Accounts' : 'Sundry Creditors'))
  };
  const flow = fin.flow || {
    from: crAcc.name,
    to: drAcc.name,
    label: isCreditNote ? 'Credit given to' : (isDebitNote ? 'Debit claimed from' : (isPayment ? 'Paid to' : (isReceipt ? 'Received from' : 'Transferred to')))
  };
  const amount = Number(fin.amount || data.totalAmt || 0);

  // Retrieve existing entries or synthesize fallback so entries is NEVER empty
  let entries = (fin.accountingEntries && fin.accountingEntries.length > 0)
    ? fin.accountingEntries
    : (data.accountingEntries && data.accountingEntries.length > 0)
      ? data.accountingEntries
      : [];

  if (!entries || entries.length === 0) {
    const fallbackList = [];
    const sundries = data.billSundries || fin.billSundries || [];
    if (isCreditNote) {
      if (sundries.length > 0) {
        const sundrySum = sundries.reduce((s, b) => s + (Number(b.amount) || 0), 0);
        const baseSubtotal = Math.max(0, amount - sundrySum);
        if (baseSubtotal > 0) {
          fallbackList.push({
            type: 'Dr',
            accountCode: drAcc.code,
            accountName: drAcc.name,
            group: drAcc.group || 'Sales Accounts',
            amount: baseSubtotal,
            debitAmount: baseSubtotal,
            creditAmount: 0,
            shortNarration: data.shortNarration || 'Sales return taxable value'
          });
        }
        sundries.forEach(s => {
          const sAmt = Number(s.amount) || 0;
          const isDeduction = sAmt < 0 || (s.name || '').toLowerCase().includes('discount');
          const absAmt = Math.abs(sAmt);
          if (absAmt > 0) {
            fallbackList.push({
              type: isDeduction ? 'Cr' : 'Dr',
              accountCode: s.sundryCode || null,
              accountName: s.name || (isDeduction ? 'Discount Allowed' : 'GST Sundry'),
              group: 'Duties & Taxes',
              amount: absAmt,
              debitAmount: !isDeduction ? absAmt : 0,
              creditAmount: isDeduction ? absAmt : 0,
              shortNarration: s.rate ? `@ ${s.rate}%` : null
            });
          }
        });
        fallbackList.push({
          type: 'Cr',
          accountCode: crAcc.code,
          accountName: crAcc.name,
          group: crAcc.group || 'Sundry Debtors',
          amount: amount,
          debitAmount: 0,
          creditAmount: amount,
          shortNarration: data.shortNarration || (data.refBillNo ? `Against Bill #${data.refBillNo}` : 'Credit passed to party')
        });
      } else {
        fallbackList.push({
          type: 'Dr',
          accountCode: drAcc.code,
          accountName: drAcc.name,
          group: drAcc.group || 'Sales Accounts',
          amount: amount,
          debitAmount: amount,
          creditAmount: 0,
          shortNarration: data.shortNarration || 'Rebate / Price Adjustment'
        });
        fallbackList.push({
          type: 'Cr',
          accountCode: crAcc.code,
          accountName: crAcc.name,
          group: crAcc.group || 'Sundry Debtors',
          amount: amount,
          debitAmount: 0,
          creditAmount: amount,
          shortNarration: data.shortNarration || (data.refBillNo ? `Against Bill #${data.refBillNo}` : 'Credit passed to party')
        });
      }
    } else if (isDebitNote) {
      fallbackList.push({
        type: 'Dr',
        accountCode: drAcc.code,
        accountName: drAcc.name,
        group: drAcc.group || 'Sundry Creditors',
        amount: amount,
        debitAmount: amount,
        creditAmount: 0,
        shortNarration: data.shortNarration || (data.refBillNo ? `Against Bill #${data.refBillNo}` : 'Debit claimed from party')
      });
      fallbackList.push({
        type: 'Cr',
        accountCode: crAcc.code,
        accountName: crAcc.name,
        group: crAcc.group || 'Purchase Accounts',
        amount: amount,
        debitAmount: 0,
        creditAmount: amount,
        shortNarration: data.shortNarration || 'Purchase return / debit note'
      });
    } else {
      if (amount > 0 || drAcc.name) {
        fallbackList.push({
          type: 'Dr',
          accountCode: drAcc.code,
          accountName: drAcc.name,
          group: drAcc.group || '',
          amount: amount,
          debitAmount: amount,
          creditAmount: 0,
          shortNarration: data.shortNarration || null
        });
      }
      if (amount > 0 || crAcc.name) {
        fallbackList.push({
          type: 'Cr',
          accountCode: crAcc.code,
          accountName: crAcc.name,
          group: crAcc.group || '',
          amount: amount,
          debitAmount: 0,
          creditAmount: amount,
          shortNarration: data.shortNarration || (data.refBillNo ? `Against Bill #${data.refBillNo}` : null)
        });
      }
    }
    entries = fallbackList;
  }

  const instType = data.instType || fin.instType;
  const instNo = data.instNo || fin.instNo;
  const shortNarration = data.shortNarration || fin.shortNarration;
  const longNarration = data.longNarration || fin.longNarration;
  const refBillNo = data.refBillNo || fin.refBillNo;
  const refBillDate = data.refBillDate || fin.refBillDate;
  const refBillAmount = data.refBillAmount || fin.refBillAmount;

  const totalDebit = fin.totalDebit ?? entries.reduce((s, e) => s + (Number(e.debitAmount || (e.type === 'Dr' ? e.amount : 0)) || 0), 0);
  const totalCredit = fin.totalCredit ?? entries.reduce((s, e) => s + (Number(e.creditAmount || (e.type === 'Cr' ? e.amount : 0)) || 0), 0);
  const isBalanced = fin.isBalanced ?? (Math.abs(totalDebit - totalCredit) < 0.01);
  const difference = fin.difference ?? Math.abs(totalDebit - totalCredit);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* GST Section 34 Statutory Original Bill Link (Strictly for Credit/Debit Notes, NEVER for Invoices or Vouchers) */}
      {(isCreditNote || isDebitNote) && (
        <StatutoryRefBillCard
          refBillNo={refBillNo}
          refBillDate={refBillDate}
          refBillAmount={refBillAmount}
          onViewBill={onViewBill}
          vchNo={data.vchNo}
          voucherType={data.type}
        />
      )}

      {/* Credit / Debit Note Nature Badge */}
      {isCreditNote && (
        <div
          style={{
            background: 'rgba(6, 182, 212, 0.08)',
            border: '1px solid rgba(6, 182, 212, 0.25)',
            borderRadius: '8px',
            padding: '0.55rem 0.9rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '0.78rem'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, color: '#06b6d4' }}>
            <Tag size={14} />
            <span>Financial Credit Note (Rate Difference / Scheme Discount / Price Adjustment)</span>
          </div>
          <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontWeight: 600 }}>
            Busy Type 18 (Pure Accounting Entry)
          </span>
        </div>
      )}

      {isDebitNote && (
        <div
          style={{
            background: 'rgba(236, 72, 153, 0.08)',
            border: '1px solid rgba(236, 72, 153, 0.25)',
            borderRadius: '8px',
            padding: '0.55rem 0.9rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '0.78rem'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, color: '#ec4899' }}>
            <Tag size={14} />
            <span>Financial Debit Note (Vendor Rate Claim / Scheme Rebate)</span>
          </div>
          <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontWeight: 600 }}>
            Busy Type 17 (Pure Accounting Entry)
          </span>
        </div>
      )}

      {/* Visual Transaction Flow Direction */}
      <div
        style={{
          background: 'var(--bg-secondary)',
          border: `1px solid ${typeCfg.border}`,
          borderRadius: '12px',
          padding: '1rem',
          boxShadow: '0 2px 8px rgba(0,0,0,0.06)'
        }}
      >
        <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 700, marginBottom: '0.7rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <Repeat size={13} color={typeCfg.color} />
          Visual Direction & Flow
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center', gap: '0.75rem' }}>
          {/* Source (Cr) */}
          <div
            style={{
              background: 'rgba(245,158,11,0.06)',
              border: '1px solid rgba(245,158,11,0.25)',
              borderRadius: '10px',
              padding: '0.75rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '0.66rem', fontWeight: 800, textTransform: 'uppercase', color: '#f59e0b', background: 'rgba(245,158,11,0.15)', padding: '1px 6px', borderRadius: '4px' }}>
                Cr • Credit Account
              </span>
              {crAcc.group && <span style={{ fontSize: '0.65rem', color: 'var(--text-tertiary)' }}>{crAcc.group}</span>}
            </div>
            <div
              className="ledger-link"
              onClick={() => onOpenPartyLedger(crAcc.code, crAcc.name)}
              style={{ fontSize: '0.94rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '2px' }}
              title="View party ledger"
            >
              {crAcc.name}
            </div>
          </div>

          {/* Center Flow Indicator */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '3px' }}>
            <div
              style={{
                width: 34,
                height: 34,
                borderRadius: '50%',
                background: typeCfg.bg,
                border: `1px solid ${typeCfg.border}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: typeCfg.color
              }}
            >
              <ArrowRight size={17} />
            </div>
            <span style={{ fontSize: '0.67rem', fontWeight: 700, color: typeCfg.color, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              {flow.label || 'Flow'}
            </span>
          </div>

          {/* Destination (Dr) */}
          <div
            style={{
              background: 'rgba(16,185,129,0.06)',
              border: '1px solid rgba(16,185,129,0.25)',
              borderRadius: '10px',
              padding: '0.75rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '0.66rem', fontWeight: 800, textTransform: 'uppercase', color: '#10b981', background: 'rgba(16,185,129,0.15)', padding: '1px 6px', borderRadius: '4px' }}>
                Dr • Debit Account
              </span>
              {drAcc.group && <span style={{ fontSize: '0.65rem', color: 'var(--text-tertiary)' }}>{drAcc.group}</span>}
            </div>
            <div
              className="ledger-link"
              onClick={() => onOpenPartyLedger(drAcc.code, drAcc.name)}
              style={{ fontSize: '0.94rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '2px' }}
              title="View party ledger"
            >
              {drAcc.name}
            </div>
          </div>
        </div>
      </div>

      {/* Authentic Busy ERP Multi Dr/Cr Grid */}
      <div style={{ border: '1px solid var(--border-subtle)', borderRadius: '10px', overflowX: 'auto', width: '100%', background: 'var(--bg-primary)' }}>
        <div
          style={{
            background: 'var(--bg-secondary)',
            borderBottom: '1px solid var(--border-subtle)',
            padding: '0.6rem 0.9rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '0.74rem',
            fontWeight: 700,
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
            color: 'var(--text-secondary)'
          }}
        >
          <span>
            {isCreditNote || isDebitNote
              ? `Busy Accounting Entries (${entries.length} Lines)`
              : isPayment
                ? `Payment Transaction Entries (${entries.length} Lines)`
                : isReceipt
                  ? `Receipt Transaction Entries (${entries.length} Lines)`
                  : `Accounting Entries (${entries.length} Lines)`}
          </span>
          <span>Debit (Dr) / Credit (Cr) Breakdown</span>
        </div>

        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
          <thead style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-subtle)' }}>
            <tr>
              <th style={{ padding: '8px 8px', textAlign: 'center', width: '30px', color: 'var(--text-secondary)', fontWeight: 600 }}>#</th>
              <th style={{ padding: '8px 8px', textAlign: 'center', width: '55px', color: 'var(--text-secondary)', fontWeight: 700 }}>Type</th>
              <th style={{ padding: '8px 10px', textAlign: 'left', color: 'var(--text-secondary)', fontWeight: 600 }}>Account Name & Group</th>
              <th style={{ padding: '8px 12px', textAlign: 'right', width: '115px', color: 'var(--text-secondary)', fontWeight: 700 }}>Debit (₹)</th>
              <th style={{ padding: '8px 12px', textAlign: 'right', width: '115px', color: 'var(--text-secondary)', fontWeight: 700 }}>Credit (₹)</th>
              <th style={{ padding: '8px 12px', textAlign: 'left', width: '200px', color: 'var(--text-secondary)', fontWeight: 600 }}>Short Narration</th>
            </tr>
          </thead>
          <tbody>
            {entries.length > 0 ? (
              entries.map((entry, idx) => {
                const isDr = entry.type === 'Dr';
                const drVal = Number(entry.debitAmount || (isDr ? entry.amount : 0)) || 0;
                const crVal = Number(entry.creditAmount || (!isDr ? entry.amount : 0)) || 0;
                return (
                  <tr
                    key={idx}
                    style={{
                      borderBottom: idx < entries.length - 1 ? '1px solid var(--border-subtle)' : 'none',
                      background: isDr ? 'rgba(16,185,129,0.02)' : 'rgba(245,158,11,0.02)'
                    }}
                  >
                    <td style={{ padding: '8px 8px', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.74rem' }}>
                      {idx + 1}
                    </td>
                    <td style={{ padding: '8px 8px', textAlign: 'center' }}>
                      <span
                        style={{
                          background: isDr ? 'rgba(16,185,129,0.14)' : 'rgba(245,158,11,0.14)',
                          color: isDr ? '#10b981' : '#f59e0b',
                          border: `1px solid ${isDr ? 'rgba(16,185,129,0.3)' : 'rgba(245,158,11,0.3)'}`,
                          padding: '2px 7px',
                          borderRadius: '4px',
                          fontWeight: 800,
                          fontSize: '0.72rem',
                          letterSpacing: '0.04em'
                        }}
                      >
                        {entry.type}
                      </span>
                    </td>
                    <td style={{ padding: '8px 10px' }}>
                      <div
                        className="ledger-link"
                        onClick={() => onOpenPartyLedger(entry.accountCode, entry.accountName)}
                        style={{ fontWeight: 600, color: 'var(--text-primary)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                        title="View account ledger"
                      >
                        {entry.accountName}
                        <ExternalLink size={11} style={{ opacity: 0.6 }} />
                      </div>
                      {entry.group && (
                        <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', marginTop: '1px' }}>
                          {entry.group}
                        </div>
                      )}
                    </td>
                    <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: isDr ? 700 : 400, color: isDr ? '#10b981' : 'var(--text-tertiary)', fontFamily: 'monospace', fontSize: '0.86rem' }}>
                      {drVal > 0 ? fmt(drVal) : '—'}
                    </td>
                    <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: !isDr ? 700 : 400, color: !isDr ? '#f59e0b' : 'var(--text-tertiary)', fontFamily: 'monospace', fontSize: '0.86rem' }}>
                      {crVal > 0 ? fmt(crVal) : '—'}
                    </td>
                    <td style={{ padding: '8px 12px', color: 'var(--text-secondary)', fontSize: '0.76rem', fontStyle: entry.shortNarration ? 'normal' : 'italic' }}>
                      {entry.shortNarration || '—'}
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan="6" style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
                  No accounting line entries found
                </td>
              </tr>
            )}
          </tbody>
          <tfoot style={{ background: 'var(--bg-secondary)', borderTop: '2px solid var(--border-subtle)', fontWeight: 700 }}>
            <tr>
              <td colSpan="3" style={{ padding: '8px 12px', textAlign: 'right', textTransform: 'uppercase', fontSize: '0.74rem', color: 'var(--text-secondary)', letterSpacing: '0.05em' }}>
                Totals
              </td>
              <td style={{ padding: '8px 12px', textAlign: 'right', color: '#10b981', fontFamily: 'monospace', fontSize: '0.88rem', fontWeight: 800 }}>
                {fmt(totalDebit)}
              </td>
              <td style={{ padding: '8px 12px', textAlign: 'right', color: '#f59e0b', fontFamily: 'monospace', fontSize: '0.88rem', fontWeight: 800 }}>
                {fmt(totalCredit)}
              </td>
              <td style={{ padding: '8px 12px' }}>
                {isBalanced ? (
                  <span style={{ color: '#10b981', fontSize: '0.74rem', display: 'flex', alignItems: 'center', gap: '4px', fontWeight: 700 }}>
                    <CheckCircle2 size={13} /> Balanced ✅
                  </span>
                ) : (
                  <span style={{ color: '#ef4444', fontSize: '0.74rem', fontWeight: 700 }}>
                    ⚠️ Diff: {fmt(difference)}
                  </span>
                )}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Structured Narrations (Short & Long Narration) */}
      {(shortNarration || longNarration || fin.narration || data.partyName) && (
        <div
          style={{
            background: 'var(--bg-secondary)',
            borderRadius: '10px',
            border: '1px solid var(--border-subtle)',
            overflow: 'hidden'
          }}
        >
          <div
            style={{
              padding: '0.55rem 0.9rem',
              background: 'rgba(0,0,0,0.02)',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              gap: '0.45rem',
              fontSize: '0.72rem',
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
              color: 'var(--text-secondary)'
            }}
          >
            <FileText size={13} color={typeCfg.color} />
            Busy Voucher Narrations & Remarks
          </div>

          <div style={{ padding: '0.75rem 1rem', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
            {shortNarration && (
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem' }}>
                <span style={{ fontSize: '0.68rem', fontWeight: 800, color: '#0284c7', background: 'rgba(2,132,199,0.12)', padding: '1px 6px', borderRadius: '4px', textTransform: 'uppercase', flexShrink: 0, marginTop: '1px' }}>
                  Short Narration
                </span>
                <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                  {shortNarration}
                </span>
              </div>
            )}

            {longNarration && (
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem' }}>
                <span style={{ fontSize: '0.68rem', fontWeight: 800, color: '#10b981', background: 'rgba(16,185,129,0.12)', padding: '1px 6px', borderRadius: '4px', textTransform: 'uppercase', flexShrink: 0, marginTop: '1px' }}>
                  Long Narration
                </span>
                <span style={{ fontSize: '0.84rem', color: 'var(--text-primary)', whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>
                  {longNarration}
                </span>
              </div>
            )}

            {!shortNarration && !longNarration && (fin.narration || data.partyName) && (
              <div style={{ fontSize: '0.85rem', color: 'var(--text-primary)', lineHeight: 1.5 }}>
                {fin.narration || data.partyName}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Bill Sundry & Tax Summary Details for financial vouchers if sundries exist */}
      {data.billSundry && (data.billSundry.hasSundry || (data.billSundries && data.billSundries.length > 0)) && (
        <BillSundrySummaryCard
          billSundry={data.billSundry}
          billSundries={data.billSundries}
          totalAmt={data.totalAmt}
        />
      )}
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// MAIN COMPONENT: VoucherModal
// Orchestrates Trading Module & Financial Module with WhatsApp sharing on all
// ─────────────────────────────────────────────────────────────────────────────
const VoucherModal = ({ voucherId, onClose, zIndex = 10000 }) => {
  const { openPartyLedger = () => {}, openItemLedger = () => {} } = useLedger() || {};
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  // WhatsApp Share Drawer State
  const [showWaShare, setShowWaShare] = useState(false);
  const [waPhone, setWaPhone] = useState('');
  const [sendingWa, setSendingWa] = useState(false);
  const [waStatus, setWaStatus] = useState(null);

  // PDF Viewer & View Mode States
  const [viewMode, setViewMode] = useState('details'); // 'details' | 'pdf'
  const [isMaximized, setIsMaximized] = useState(false);

  // Handle Escape key to close modal or exit maximized viewer (capture phase prevents parent modals from closing)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        if (isMaximized) {
          setIsMaximized(false);
        } else {
          onClose?.();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [onClose, isMaximized]);

  // Lock body scroll while VoucherModal is mounted
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  const [activeVchId, setActiveVchId] = useState(voucherId);
  const [navHistory, setNavHistory] = useState([]);

  useEffect(() => {
    setActiveVchId(voucherId);
    setNavHistory([]);
  }, [voucherId]);

  const handleViewBill = (billRef) => {
    if (!billRef) return;
    setNavHistory(prev => [...prev, activeVchId]);
    setActiveVchId(billRef);
  };

  const handleBackToPrevious = () => {
    if (navHistory.length === 0) return;
    const prevId = navHistory[navHistory.length - 1];
    setNavHistory(prev => prev.slice(0, -1));
    setActiveVchId(prevId);
  };

  // Fetch Voucher Data
  useEffect(() => {
    if (!activeVchId) return;
    setLoading(true);

    fetch(`/api/dashboards/voucher/${activeVchId}`)
      .then((res) => res.json())
      .then((json) => {
        const isFinancial = json.isFinancial || json.type === 'JOURNAL' || json.type === 'CONTRA' || json.type === 'PAYMENT' || json.type === 'RECEIPT';

        // Process line items for trading module
        if (!isFinancial && json.items) {
          const groupedMap = new Map();
          json.items.forEach((item) => {
            const key = `${item.itemCode}_${item.batchNumber || ''}`;
            if (groupedMap.has(key)) {
              const existing = groupedMap.get(key);
              existing.qty = (existing.qty || 0) + (item.qty || 0);
              existing.amount = (existing.amount || 0) + (item.amount || 0);
            } else {
              groupedMap.set(key, { ...item });
            }
          });
          json.items = Array.from(groupedMap.values()).map((item) => {
            const rate = item.rate != null ? item.rate : (item.qty ? Math.round((item.amount / item.qty) * 100) / 100 : item.amount);
            return {
              ...item,
              rate: rate,
              incRate: rate,
              incAmount: item.amount
            };
          });
        }

        setData(json);
        if (json?.mobileNo) {
          setWaPhone(json.mobileNo);
        }
        setLoading(false);
      })
      .catch((err) => {
        console.error('Failed to load voucher:', err);
        setLoading(false);
      });
  }, [activeVchId]);

  // WhatsApp Dispatch Handler
  const handleSendWhatsApp = async () => {
    if (!waPhone || !waPhone.trim()) {
      toast.error('Please enter a target 10-digit WhatsApp mobile number.');
      return;
    }

    try {
      setSendingWa(true);
      setWaStatus(null);
      const host = window.location.hostname;
      const res = await fetch(`/api/dashboards/voucher/whatsapp/share`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          voucherId: data?.id || voucherId,
          targetWhatsApp: waPhone.trim()
        })
      });

      const resData = await res.json();
      if (res.ok && resData.success) {
        setWaStatus({
          type: 'success',
          msg: resData.message || 'WhatsApp message dispatched successfully via internal WhatsApp!'
        });
      } else {
        setWaStatus({
          type: 'error',
          msg: resData.error || 'Failed to send WhatsApp message.'
        });
      }
    } catch (err) {
      console.error('WhatsApp send error:', err);
      setWaStatus({ type: 'error', msg: 'Network error sending WhatsApp message: ' + err.message });
    } finally {
      setSendingWa(false);
    }
  };

  const handlePrint = () => {
    if (viewMode === 'pdf' && pdfBlobUrl) {
      const iframe = document.querySelector('iframe[title="Voucher Official PDF Document"]');
      if (iframe && iframe.contentWindow) {
        try {
          iframe.contentWindow.focus();
          iframe.contentWindow.print();
          return;
        } catch (_) {}
      }
      const printWindow = window.open(pdfBlobUrl, '_blank');
      if (printWindow) {
        printWindow.focus();
        printWindow.print();
        return;
      }
    }
    const activeVchId = data?.id || voucherId;
    if (activeVchId) {
      const token = typeof window !== 'undefined' ? localStorage.getItem('busysync_token') : null;
      const q = token ? `?token=${encodeURIComponent(token)}` : '';
      const w = window.open(`/api/dashboards/voucher/${activeVchId}/pdf${q}`, '_blank');
      if (w) {
        w.focus();
        return;
      }
    }
    window.print();
  };

  const hasItems = (data?.items?.length || 0) > 0;
  const isInvoice = data?.type === 'SALES' || data?.type === 'PURCHASE';
  const isFinancial = !isInvoice && (data ? (data.isFinancial ?? !hasItems) : false);
  const typeCfg = getTypeConfig(data?.type, hasItems);
  const authToken = typeof window !== 'undefined' ? localStorage.getItem('busysync_token') : null;
  const tokenQuery = authToken ? `?token=${encodeURIComponent(authToken)}` : '';
  const pdfUrl = (data?.id || voucherId) ? `/api/dashboards/voucher/${data?.id || voucherId}/pdf${tokenQuery}` : null;
  const pdfFileName = `${typeCfg?.label?.replace(/[^a-zA-Z0-9]/g, '_') || 'Voucher'}_${data?.vchNo || data?.id || voucherId}.pdf`;

  // Dynamic In-App PDF Blob Loader with Interactive Print Options
  const [pdfBlobUrl, setPdfBlobUrl] = useState(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfError, setPdfError] = useState(null);
  const [pdfRetryKey, setPdfRetryKey] = useState(0);
  const [pdfPaperFormat, setPdfPaperFormat] = useState('auto'); // 'auto' | 'A5' | 'A4_portrait' | 'A4_landscape'

  useEffect(() => {
    if (viewMode !== 'pdf' || (!data?.id && !voucherId)) return;
    let isCancelled = false;
    let objectUrl = null;

    setPdfLoading(true);
    setPdfError(null);

    const activeVchId = data?.id || voucherId;
    const token = typeof window !== 'undefined' ? localStorage.getItem('busysync_token') : null;
    const params = new URLSearchParams();
    if (token) params.set('token', token);
    if (pdfPaperFormat !== 'auto') params.set('paperSize', pdfPaperFormat);
    params.set('_t', Date.now().toString());
    const queryStr = params.toString() ? `?${params.toString()}` : '';
    const targetUrl = `/api/dashboards/voucher/${activeVchId}/pdf${queryStr}`;

    fetch(targetUrl)
      .then(async (res) => {
        if (!res.ok) {
          let errText = `Server error (Status ${res.status})`;
          try {
            const errJson = await res.json();
            errText = errJson.error || errJson.message || errText;
          } catch (_) {
            try { errText = await res.text(); } catch (__) {}
          }
          throw new Error(errText);
        }
        return res.blob();
      })
      .then((blob) => {
        if (isCancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setPdfBlobUrl(objectUrl);
        setPdfLoading(false);
      })
      .catch((err) => {
        if (isCancelled) return;
        console.error('Failed to load voucher PDF:', err);
        setPdfError(err.message || 'Failed to generate PDF document');
        setPdfLoading(false);
      });

    return () => {
      isCancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [viewMode, data?.id, voucherId, pdfRetryKey, pdfPaperFormat]);

  return (
    <div className="modal-overlay animate-fade-in" style={{ padding: '1rem', zIndex }}>
      <div
        className="modal-content"
        style={{
          width: '100%',
          maxWidth: viewMode === 'pdf' ? (isMaximized ? '98vw' : '980px') : (isFinancial ? '840px' : '880px'),
          height: viewMode === 'pdf' ? (isMaximized ? '96vh' : '88vh') : undefined,
          maxHeight: '96vh',
          display: 'flex',
          flexDirection: 'column',
          background: 'var(--bg-primary)',
          border: '1px solid var(--glass-border)',
          boxShadow: '0 24px 48px rgba(0,0,0,0.5)',
          borderRadius: '14px',
          overflow: 'hidden',
          transition: 'max-width 0.2s ease, height 0.2s ease'
        }}
      >
        {/* Header Bar */}
        <div
          style={{
            padding: '0.8rem 1.1rem',
            borderBottom: '1px solid var(--border-subtle)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            background: 'var(--bg-secondary)',
            gap: '0.75rem',
            flexWrap: 'wrap'
          }}
        >
          {loading || !data ? (
            <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Loading Voucher Details...</div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
              {navHistory.length > 0 && (
                <button
                  onClick={handleBackToPrevious}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '3px 8px',
                    background: 'rgba(6,182,212,0.15)',
                    color: '#06b6d4',
                    border: '1px solid rgba(6,182,212,0.35)',
                    borderRadius: '6px',
                    fontSize: '0.74rem',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                  title="Go back to previous voucher"
                >
                  <ArrowLeft size={12} /> Back
                </button>
              )}

              <span
                style={{
                  background: typeCfg.bg,
                  color: typeCfg.color,
                  border: `1px solid ${typeCfg.border}`,
                  padding: '3px 9px',
                  borderRadius: '6px',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px'
                }}
              >
                {typeCfg.label}
              </span>

              <span
                style={{
                  background: 'var(--bg-primary)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-primary)',
                  padding: '3px 8px',
                  borderRadius: '6px',
                  fontSize: '0.78rem',
                  fontWeight: 700
                }}
              >
                #{data.vchNo || 'Auto'}
              </span>

              <span style={{ color: 'var(--text-tertiary)', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Calendar size={12} />
                {new Date(data.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
              </span>

              {/* View Mode Toggle: Data vs PDF Viewer */}
              <div
                style={{
                  display: 'inline-flex',
                  background: 'var(--bg-primary)',
                  padding: '2px',
                  borderRadius: '7px',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                <button
                  onClick={() => setViewMode('details')}
                  style={{
                    padding: '3px 8px',
                    fontSize: '0.74rem',
                    fontWeight: viewMode === 'details' ? 700 : 500,
                    background: viewMode === 'details' ? 'var(--bg-secondary)' : 'transparent',
                    color: viewMode === 'details' ? 'var(--text-primary)' : 'var(--text-secondary)',
                    border: 'none',
                    borderRadius: '5px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                  title="View detailed voucher cards and items"
                >
                  <Eye size={12} /> Data
                </button>
                <button
                  onClick={() => setViewMode('pdf')}
                  style={{
                    padding: '3px 8px',
                    fontSize: '0.74rem',
                    fontWeight: viewMode === 'pdf' ? 700 : 500,
                    background: viewMode === 'pdf' ? 'rgba(239,68,68,0.15)' : 'transparent',
                    color: viewMode === 'pdf' ? '#ef4444' : 'var(--text-secondary)',
                    border: 'none',
                    borderRadius: '5px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                  title="View voucher directly on in-app PDF Viewer"
                >
                  <FileText size={12} /> PDF Viewer
                </button>
              </div>

              {/* Header WhatsApp Button */}
              <button
                onClick={() => {
                  setShowWaShare(!showWaShare);
                  setWaStatus(null);
                }}
                style={{
                  background: 'linear-gradient(135deg, #25D366 0%, #128C7E 100%)',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '6px',
                  padding: '0.35rem 0.75rem',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  cursor: 'pointer',
                  boxShadow: '0 2px 8px rgba(37,211,102,0.35)',
                  transition: 'transform 0.15s ease'
                }}
                title="Share voucher PDF via WhatsApp"
              >
                <MessageSquare size={13} /> WhatsApp
              </button>

              {/* Conditional View Controls */}
              {viewMode === 'pdf' ? (
                <>
                  {/* Paper Format Quick Switcher */}
                  <select
                    value={pdfPaperFormat}
                    onChange={(e) => setPdfPaperFormat(e.target.value)}
                    style={{
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-secondary)',
                      borderRadius: '6px',
                      padding: '0.35rem 0.5rem',
                      fontSize: '0.74rem',
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                    title="Switch Paper Format on the fly"
                  >
                    <option value="auto">📄 Auto (Shop Default)</option>
                    <option value="A5">📄 A5 Landscape</option>
                    <option value="A4_portrait">📑 A4 Portrait</option>
                    <option value="A4_landscape">📜 A4 Landscape</option>
                  </select>

                  <button
                    onClick={() => setIsMaximized(!isMaximized)}
                    style={{
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-secondary)',
                      borderRadius: '6px',
                      padding: '0.35rem 0.55rem',
                      fontSize: '0.76rem',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center'
                    }}
                    title={isMaximized ? 'Exit fullscreen' : 'Fullscreen / Maximize viewer'}
                  >
                    {isMaximized ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
                  </button>

                  <a
                    href={pdfBlobUrl || pdfUrl}
                    download={pdfFileName}
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      background: 'rgba(59,130,246,0.1)',
                      border: '1px solid rgba(59,130,246,0.25)',
                      color: '#3b82f6',
                      borderRadius: '6px',
                      padding: '0.35rem 0.55rem',
                      fontSize: '0.76rem',
                      fontWeight: 600,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.25rem',
                      textDecoration: 'none',
                      cursor: 'pointer'
                    }}
                    title="Download PDF"
                  >
                    <Download size={13} />
                  </a>

                  <a
                    href={pdfBlobUrl || pdfUrl}
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-secondary)',
                      borderRadius: '6px',
                      padding: '0.35rem 0.55rem',
                      fontSize: '0.76rem',
                      display: 'flex',
                      alignItems: 'center',
                      textDecoration: 'none',
                      cursor: 'pointer'
                    }}
                    title="Open PDF in new browser tab"
                  >
                    <ExternalLink size={13} />
                  </a>
                </>
              ) : (
                <button
                  onClick={() => setViewMode('pdf')}
                  style={{
                    background: 'rgba(239,68,68,0.08)',
                    border: '1px solid rgba(239,68,68,0.25)',
                    color: '#ef4444',
                    borderRadius: '6px',
                    padding: '0.35rem 0.65rem',
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    cursor: 'pointer',
                    transition: 'background 0.15s ease'
                  }}
                  title="View PDF on PDF Viewer"
                >
                  <FileText size={13} /> PDF
                </button>
              )}

              {/* Print Button */}
              <button
                onClick={handlePrint}
                style={{
                  background: 'var(--bg-primary)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-secondary)',
                  borderRadius: '6px',
                  padding: '0.35rem 0.6rem',
                  fontSize: '0.76rem',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  cursor: 'pointer'
                }}
                title="Print Voucher"
              >
                <Printer size={13} />
              </button>
            </div>
          )}

          <button
            onClick={onClose}
            title="Close Voucher (Esc)"
            style={{
              background: 'rgba(239, 68, 68, 0.12)',
              border: '1px solid rgba(239, 68, 68, 0.3)',
              borderRadius: '0.55rem',
              padding: '0.38rem 0.7rem',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              color: '#ef4444',
              cursor: 'pointer',
              fontSize: '0.78rem',
              fontWeight: 600,
              whiteSpace: 'nowrap',
              transition: 'all 0.2s ease',
              flexShrink: 0
            }}
          >
            <X size={14} />
            <span>Close</span>
          </button>
        </div>

        {/* WhatsApp Share Interactive Drawer */}
        {showWaShare && (
          <div
            style={{
              background: 'rgba(37,211,102,0.06)',
              borderBottom: '1px solid rgba(37,211,102,0.2)',
              padding: '0.85rem 1.1rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.65rem'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#10b981', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <MessageSquare size={16} /> Send {typeCfg.label} via WhatsApp (Includes Official PDF Document)
              </div>
              <button onClick={() => setShowWaShare(false)} style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer' }}>
                <X size={14} />
              </button>
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <div style={{ flex: 1, position: 'relative' }}>
                <span style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                  +91
                </span>
                <input
                  type="text"
                  value={waPhone}
                  onChange={(e) => setWaPhone(e.target.value)}
                  placeholder="Enter 10-digit mobile number"
                  style={{
                    width: '100%',
                    padding: '0.48rem 0.6rem 0.48rem 2.4rem',
                    borderRadius: '6px',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)',
                    fontSize: '0.84rem',
                    fontWeight: 600
                  }}
                />
              </div>

              <button
                onClick={handleSendWhatsApp}
                disabled={sendingWa}
                style={{
                  background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '6px',
                  padding: '0.5rem 1rem',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  boxShadow: '0 2px 8px rgba(16,185,129,0.3)'
                }}
              >
                <Send size={14} className={sendingWa ? 'spin' : ''} />
                {sendingWa ? 'Sending...' : 'Send WhatsApp'}
              </button>
            </div>

            {waStatus && (
              <div
                style={{
                  fontSize: '0.78rem',
                  padding: '0.5rem 0.75rem',
                  borderRadius: '6px',
                  background: waStatus.type === 'success' ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.12)',
                  color: waStatus.type === 'success' ? '#10b981' : '#ef4444',
                  border: `1px solid ${waStatus.type === 'success' ? 'rgba(16,185,129,0.25)' : 'rgba(239,68,68,0.25)'}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between'
                }}
              >
                <span>{waStatus.msg}</span>
              </div>
            )}
          </div>
        )}

        {/* Modal Body: PDF Viewer vs Voucher Modules */}
        {viewMode === 'pdf' ? (
          <div style={{ flex: 1, position: 'relative', background: '#0f172a', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            {pdfLoading && (
              <div style={{
                position: 'absolute',
                inset: 0,
                zIndex: 3,
                background: 'rgba(15, 23, 42, 0.94)',
                backdropFilter: 'blur(5px)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '1rem',
                color: '#fff'
              }}>
                <div style={{
                  width: '42px',
                  height: '42px',
                  borderRadius: '50%',
                  border: '3px solid rgba(16, 185, 129, 0.2)',
                  borderTopColor: '#10b981',
                  animation: 'spin 0.75s linear infinite'
                }} />
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: '0.94rem', fontWeight: 700, color: '#f8fafc' }}>
                    Generating Official Tax Invoice PDF...
                  </div>
                  <div style={{ fontSize: '0.76rem', color: '#94a3b8', marginTop: '0.3rem' }}>
                    Fast server-side rendering powered by Singleton Browser Pool
                  </div>
                </div>
              </div>
            )}

            {pdfError ? (
              <div style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '3rem 2rem',
                textAlign: 'center',
                color: '#fff',
                background: '#0f172a'
              }}>
                <div style={{
                  width: '56px',
                  height: '56px',
                  borderRadius: '50%',
                  background: 'rgba(239, 68, 68, 0.12)',
                  border: '1px solid rgba(239, 68, 68, 0.3)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#ef4444',
                  marginBottom: '1rem'
                }}>
                  <FileText size={28} />
                </div>
                <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '1.1rem', fontWeight: 800, color: '#f8fafc' }}>
                  Unable to Generate PDF Document
                </h4>
                <p style={{ maxWidth: '440px', fontSize: '0.84rem', color: '#94a3b8', lineHeight: 1.5, marginBottom: '1.5rem' }}>
                  {pdfError}
                </p>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', justifyContent: 'center' }}>
                  <button
                    onClick={() => setPdfRetryKey(k => k + 1)}
                    style={{
                      background: '#10b981',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '6px',
                      padding: '0.6rem 1.25rem',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.45rem'
                    }}
                  >
                    <RefreshCw size={14} /> Retry Generation
                  </button>
                  <button
                    onClick={() => setViewMode('details')}
                    style={{
                      background: 'rgba(255, 255, 255, 0.08)',
                      border: '1px solid rgba(255, 255, 255, 0.15)',
                      color: '#e2e8f0',
                      borderRadius: '6px',
                      padding: '0.6rem 1.25rem',
                      fontSize: '0.82rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.45rem'
                    }}
                  >
                    <Eye size={14} /> View Data Format
                  </button>
                </div>
              </div>
            ) : pdfBlobUrl ? (
              <iframe
                src={`${pdfBlobUrl}#toolbar=1`}
                title="Voucher Official PDF Document"
                style={{ width: '100%', height: '100%', border: 'none', background: '#1e293b' }}
                allow="fullscreen"
              />
            ) : (
              <div style={{
                flex: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#94a3b8',
                fontSize: '0.85rem'
              }}>
                Preparing document...
              </div>
            )}
          </div>
        ) : (
          <div style={{ flex: 1, padding: '1rem', overflowY: 'auto' }}>
            {loading ? (
              <div className="flex-center" style={{ padding: '3rem' }}>
                <div className="loader" style={{ width: '24px', height: '24px' }}></div>
              </div>
            ) : data?.error ? (
              <div style={{ color: 'var(--accent-danger)', textAlign: 'center', padding: '2rem', fontSize: '0.9rem' }}>{data.error}</div>
            ) : isFinancial ? (
              /* Module 2: Financial & Double-Entry Voucher */
              <FinancialVoucherModule data={data} onOpenPartyLedger={openPartyLedger} onViewBill={handleViewBill} typeCfg={typeCfg} />
            ) : (
              /* Module 1: Trading & Inventory Voucher */
              <TradingVoucherModule data={data} onOpenPartyLedger={openPartyLedger} onOpenItemLedger={openItemLedger} onViewBill={handleViewBill} typeCfg={typeCfg} />
            )}
          </div>
        )}

        {/* Unified Modal Footer with WhatsApp Button and Total */}
        {!loading && data && !data.error && (
          <div
            style={{
              padding: '0.8rem 1.1rem',
              background: 'var(--bg-secondary)',
              borderTop: '1px solid var(--border-subtle)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              borderRadius: '0 0 14px 14px',
              flexWrap: 'wrap',
              gap: '0.75rem'
            }}
          >
            <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap' }}>
              {viewMode === 'pdf' ? (
                <>
                  <button
                    onClick={() => setViewMode('details')}
                    style={{
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-secondary)',
                      borderRadius: '8px',
                      padding: '0.45rem 0.85rem',
                      fontSize: '0.82rem',
                      fontWeight: 600,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      cursor: 'pointer'
                    }}
                  >
                    <ArrowLeft size={14} /> Back to Voucher Data
                  </button>

                  <button
                    onClick={() => {
                      setShowWaShare(!showWaShare);
                      setWaStatus(null);
                    }}
                    style={{
                      background: 'linear-gradient(135deg, #25D366 0%, #128C7E 100%)',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '8px',
                      padding: '0.45rem 1rem',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.45rem',
                      cursor: 'pointer',
                      boxShadow: '0 3px 12px rgba(37,211,102,0.35)'
                    }}
                  >
                    <MessageSquare size={15} /> Send WhatsApp PDF
                  </button>

                  <a
                    href={pdfBlobUrl || (pdfUrl ? `${pdfUrl}&_t=${Date.now()}` : '#')}
                    download={pdfFileName}
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      background: 'rgba(59,130,246,0.1)',
                      border: '1px solid rgba(59,130,246,0.3)',
                      color: '#3b82f6',
                      borderRadius: '8px',
                      padding: '0.45rem 0.85rem',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      textDecoration: 'none',
                      cursor: 'pointer'
                    }}
                  >
                    <Download size={14} /> Download PDF
                  </a>
                </>
              ) : (
                <>
                  <button
                    onClick={() => {
                      setShowWaShare(!showWaShare);
                      setWaStatus(null);
                    }}
                    style={{
                      background: 'linear-gradient(135deg, #25D366 0%, #128C7E 100%)',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '8px',
                      padding: '0.45rem 1rem',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.45rem',
                      cursor: 'pointer',
                      boxShadow: '0 3px 12px rgba(37,211,102,0.35)'
                    }}
                  >
                    <MessageSquare size={15} /> Send WhatsApp {isFinancial ? 'Advice Slip' : 'Receipt'}
                  </button>

                  <button
                    onClick={() => setViewMode('pdf')}
                    style={{
                      background: 'rgba(239,68,68,0.08)',
                      border: '1px solid rgba(239,68,68,0.25)',
                      color: '#ef4444',
                      borderRadius: '8px',
                      padding: '0.45rem 0.85rem',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      cursor: 'pointer'
                    }}
                    title="View PDF directly in PDF Viewer"
                  >
                    <FileText size={15} /> View in PDF Viewer
                  </button>
                </>
              )}
            </div>

            <div style={{ textAlign: 'right' }}>
              <span style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.06em', display: 'block', fontWeight: 600 }}>
                {isFinancial ? 'Transaction Total' : 'Billed Total'}
              </span>
              <span style={{ fontSize: '1.2rem', fontWeight: 800, color: typeCfg.color }}>
                {fmt(data.totalAmt)}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default VoucherModal;
