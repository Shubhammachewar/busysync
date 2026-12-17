import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Search, User, Package, FileText, Phone, MapPin, X, TrendingUp, 
  CornerDownLeft, Clock, History, Sparkles, Compass, ShoppingBag, 
  Tag, ArrowLeftRight, Truck, AlertTriangle, CreditCard, BarChart2, 
  Layers, Activity, Zap, Users, Smartphone, Send, Target, Gift, 
  Settings, Landmark, Leaf, Percent, ShieldCheck, Factory 
} from 'lucide-react';
import { useLedger } from '../contexts/LedgerContext';
import { useAuth } from '../contexts/AuthContext';
import { getSoftwareMeta } from '../utils/softwareBadge';

const RECENT_SEARCHES_KEY = 'busysync_recent_searches';

const QUICK_DESTINATIONS = [
  { label: 'Credit Shield', path: '/credit-score', icon: ShieldCheck, color: '#6366f1', desc: '0-900 Credit score & bad debt lockout' },
  { label: 'Profit Margins', path: '/profitability', icon: TrendingUp, color: '#10b981', desc: 'Product, category & customer gross margins' },
  { label: 'Sales Analytics', path: '/sales', icon: TrendingUp, color: '#10b981', desc: 'Revenue velocity & AOV' },
  { label: 'Party Analytics', path: '/party-analytics', icon: User, color: '#3b82f6', desc: 'Behavioral DSO, aging & passbook' },
  { label: 'Inventory Valuation', path: '/inventory', icon: Package, color: '#f59e0b', desc: 'Stock in hand & dead capital' },
  { label: 'Outstanding Receivables', path: '/outstanding', icon: Clock, color: '#8b5cf6', desc: 'Unpaid bills & collection turnaround' },
  { label: 'AI CFO', path: '/cfo', icon: Sparkles, color: '#ec4899', desc: 'Cashflow forecasting & P&L metrics' },
  { label: 'Day Book', path: '/day-book', icon: FileText, color: '#06b6d4', desc: 'Daily vouchers & transactions' },
];

// 🌟 Comprehensive Software Functions & Feature Actions Catalog 🌟
const SOFTWARE_FUNCTIONS = [
  // Analytics
  { id: 'credit-score', title: 'Vyapaar Credit Score (0-900) & Bad Debt Shield', path: '/credit-score', category: 'Analytics', icon: ShieldCheck, color: '#6366f1', keywords: ['credit score', 'cibil', 'bad debt', 'credit limit', 'lockout', 'debtor rating', 'udhari', 'debt trap', 'credit shield'] },
  { id: 'sales-analytics', title: 'Sales Analytics & Revenue', path: '/sales', category: 'Analytics', icon: TrendingUp, color: '#10b981', keywords: ['sales', 'revenue', 'turnover', 'billed', 'aov', 'daily sales', 'monthly sales', 'returns', 'margin'] },
  { id: 'purchase-analytics', title: 'Purchase Analytics & Procurement', path: '/purchase', category: 'Analytics', icon: ShoppingBag, color: '#3b82f6', keywords: ['purchase', 'procurement', 'vendor spend', 'supplier purchase', 'inward', 'orders'] },
  { id: 'inventory-dashboard', title: 'Inventory Valuation & Stock Status', path: '/inventory', category: 'Analytics', icon: Package, color: '#f59e0b', keywords: ['inventory', 'stock', 'valuation', 'godown', 'warehouse', 'negative stock', 'dead capital', 'closing stock', 'margin buffer'] },
  { id: 'party-analytics', title: 'Party Analytics & Intelligence', path: '/party-analytics', category: 'Analytics', icon: User, color: '#3b82f6', keywords: ['party', 'customer analytics', 'dso', 'turnaround', 'aging waterfall', 'passbook', 'health score', 'ledger'] },
  { id: 'item-analytics', title: 'Item Analytics & Movement', path: '/item-analytics', category: 'Analytics', icon: Package, color: '#8b5cf6', keywords: ['item analytics', 'sku', 'product ledger', 'item turnover', 'fast moving', 'slow moving'] },
  { id: 'outstanding', title: 'Outstanding Receivables & Payables', path: '/outstanding', category: 'Analytics', icon: Clock, color: '#ef4444', keywords: ['outstanding', 'receivables', 'payables', 'aging slabs', 'bill aging', 'unpaid', 'overdue', 'udhari', 'collections'] },

  // Operations
  { id: 'daybook', title: 'Day Book (Daily Vouchers)', path: '/day-book', category: 'Operations', icon: FileText, color: '#06b6d4', keywords: ['daybook', 'day book', 'daily vouchers', 'daily register', 'daily entry', 'today transactions', 'day entry'] },
  { id: 'stock-transfer', title: 'Stock Transfer (MC-to-MC)', path: '/busy-on-web?tab=STOCK_TRANSFER', category: 'Operations', icon: ArrowLeftRight, color: '#3b82f6', keywords: ['stock transfer', 'material centre', 'godown transfer', 'mc to mc', 'warehouse shift', 'transfer stock'] },
  { id: 'online-delivery', title: 'Online Delivery & Couriers', path: '/online-delivery', category: 'Operations', icon: Truck, color: '#f97316', keywords: ['delivery', 'courier', 'dispatch', 'tracking', 'shipping', 'parcel', 'logistics'] },
  { id: 'transit-slip', title: 'Transit Slip Generator', path: '/transit-slip', category: 'Operations', icon: Truck, color: '#6366f1', keywords: ['transit slip', 'transport slip', 'lr', 'bilty', 'gate pass', 'eway bill', 'transport'] },
  { id: 'stock-movement', title: 'Stock Movement Register', path: '/stock-movement', category: 'Operations', icon: History, color: '#8b5cf6', keywords: ['stock movement', 'inward outward', 'movement register', 'item consumption', 'stock audit'] },
  { id: 'stock-aging', title: 'Stock Aging Dashboard', path: '/stock-aging', category: 'Operations', icon: Clock, color: '#eab308', keywords: ['stock aging', 'slow moving', 'aging brackets', 'dormant inventory', 'holding period'] },
  { id: 'expiry', title: 'Batch Expiry Management', path: '/expiry', category: 'Operations', icon: AlertTriangle, color: '#ef4444', keywords: ['expiry', 'expired', 'batch expiry', 'near expiry', 'shelf life', 'damage', 'batch'] },
  { id: 'overdue-interest', title: 'Overdue Interest & Vyaaj Engine', path: '/overdue-interest', category: 'Operations', icon: Percent, color: '#f59e0b', keywords: ['vyaaj', 'interest', 'overdue interest', 'late fee', 'debit note', 'interest waiver', 'settlement', 'penalty'] },

  // Finance & Accounts
  { id: 'ai-cfo', title: 'AI CFO Financial Health & Runway', path: '/ai-cfo', category: 'Finance', icon: Sparkles, color: '#ec4899', keywords: ['cfo', 'ai cfo', 'financial health', 'runway', 'cash burn', 'working capital forecast', 'solvency', 'forecast'] },
  { id: 'bill-management', title: 'Bill Receivables & Payables', path: '/outstanding?tab=bill_receivables', category: 'Finance', icon: FileText, color: '#3b82f6', keywords: ['bills', 'bill receivables', 'bill payables', 'bill management', 'fifo bills', 'unpaid invoices'] },
  { id: 'payment-analytics', title: 'Payment Analytics & Modes', path: '/payment-analytics', category: 'Finance', icon: CreditCard, color: '#10b981', keywords: ['payment analytics', 'collections', 'cash bank', 'upi collections', 'payment modes', 'digital payments'] },
  { id: 'report-builder', title: 'Custom Report Builder', path: '/report-builder', category: 'Finance', icon: BarChart2, color: '#6366f1', keywords: ['report builder', 'custom reports', 'pivot table', 'export excel', 'audit reports', 'spreadsheet'] },
  { id: 'gst-dashboard', title: 'GST Reports & Registers', path: '/gst', category: 'Finance', icon: FileText, color: '#8b5cf6', keywords: ['gst', 'gstr1', 'gstr-1', 'gstr3b', 'gstr-3b', 'tax invoice', 'hsn', 'gst summary', 'tax return'] },
  { id: 'pnl', title: 'Profit & Loss (P&L) Statement', path: '/pnl', category: 'Finance', icon: BarChart2, color: '#10b981', keywords: ['pnl', 'p&l', 'profit and loss', 'net profit', 'gross profit', 'expenses', 'income statement', 'profitability'] },
  { id: 'profitability', title: 'Profitability & Margins (Product, Category, Customer)', path: '/profitability', category: 'Finance', icon: TrendingUp, color: '#10b981', keywords: ['profit', 'margins', 'gross profit', 'cogs', 'category profit', 'customer profit', 'dead capital', 'markup', 'star products', 'dead stock'] },
  { id: 'balance-sheet', title: 'Balance Sheet Statement', path: '/balance-sheet', category: 'Finance', icon: Layers, color: '#3b82f6', keywords: ['balance sheet', 'assets', 'liabilities', 'capital account', 'equity', 'net worth', 'financial position'] },
  { id: 'cash-flow', title: 'Cash Flow Statement', path: '/cash-flow', category: 'Finance', icon: Activity, color: '#06b6d4', keywords: ['cash flow', 'cashflow', 'operating cash', 'inflow outflow', 'cash forecast', 'bank balance'] },

  // Busy On Web Direct Actions
  { id: 'bow-pos', title: '⚡ Web POS Terminal Billing', path: '/busy-on-web?tab=POS', category: 'Busy On Web', icon: Zap, color: '#eab308', keywords: ['pos', 'billing', 'barcode', 'retail billing', 'quick bill', 'counter sale', 'cash counter'] },
  { id: 'bow-sales-bill', title: '🧾 Sales Invoice Entry (BUSY)', path: '/busy-on-web?tab=SALES_BILL', category: 'Busy On Web', icon: FileText, color: '#10b981', keywords: ['create invoice', 'sales entry', 'make bill', 'new sale', 'b2b bill', 'tax bill'] },
  { id: 'bow-purchase-bill', title: '📥 Purchase Bill Inward (BUSY)', path: '/busy-on-web?tab=PURCHASE_BILL', category: 'Busy On Web', icon: Truck, color: '#3b82f6', keywords: ['purchase entry', 'inward bill', 'record purchase', 'vendor invoice', 'raw material inward'] },
  { id: 'bow-mfg', title: 'Manufacturing Studio (Bill of Materials)', path: '/manufacturing', category: 'Busy On Web', icon: Factory, color: '#8b5cf6', keywords: ['manufacturing', 'bom', 'bill of materials', 'recipe', 'production run', 'finished goods', 'raw materials'] },
  { id: 'bow-receipt', title: '💳 Payment & Receipt Entry', path: '/busy-on-web?tab=RECEIPT', category: 'Busy On Web', icon: CreditCard, color: '#8b5cf6', keywords: ['receipt entry', 'payment entry', 'record payment', 'customer collection', 'voucher create'] },
  { id: 'bow-party-modify', title: '👥 Create / Edit Party Master', path: '/busy-on-web?tab=PARTY_MODIFY', category: 'Busy On Web', icon: User, color: '#3b82f6', keywords: ['create party', 'new customer', 'new supplier', 'edit account', 'gst verification', 'party master'] },
  { id: 'bow-item-modify', title: '📦 Create / Edit Item & Rates', path: '/busy-on-web?tab=MODIFY', category: 'Busy On Web', icon: Package, color: '#f59e0b', keywords: ['create item', 'new product', 'item rates', 'hsn code', 'selling price edit', 'item master'] },
  { id: 'tally-on-web', title: '🌐 Tally On Web (Live XML & Offline Queue)', path: '/tally-on-web', category: 'Tally On Web', icon: Zap, color: '#0ea5e9', keywords: ['tally', 'tally on web', 'tallyprime', 'xml push', 'port 9000', 'tally billing', 'tally voucher'] },

  // CRM & WhatsApp
  { id: 'contact-manager', title: 'Contact Directory & Google Sync', path: '/contact-manager', category: 'CRM', icon: Users, color: '#3b82f6', keywords: ['contacts', 'phonebook', 'google contacts', 'sync contacts', 'farmer directory', 'mobile directory'] },
  { id: 'whatsapp-suite', title: 'WhatsApp Gateway & QR Connection', path: '/whatsapp-suite', category: 'WhatsApp', icon: Smartphone, color: '#10b981', keywords: ['whatsapp', 'qr code', 'whatsapp connect', 'gateway', 'phone link', 'whatsapp status'] },
  { id: 'smart-messaging', title: 'Smart Broadcast Messaging', path: '/smart-messaging', category: 'WhatsApp', icon: Send, color: '#8b5cf6', keywords: ['broadcast', 'bulk message', 'campaign', 'whatsapp blast', 'announcement', 'promo'] },
  { id: 'smart-reminders', title: 'Automated Payment Reminders', path: '/smart-reminders', category: 'WhatsApp', icon: Clock, color: '#f59e0b', keywords: ['reminders', 'automated payment', 'due reminder', 'overdue whatsapp', 'tithi', 'taqaza'] },
  { id: 'customer-retention', title: 'Customer Retention & Churn AI', path: '/retention', category: 'CRM', icon: Target, color: '#ef4444', keywords: ['retention', 'churn', 'slipping customers', 'dormant customers', 'customer loyalty', 'churn prediction'] },
  { id: 'occasions', title: 'Birthday & Anniversary Greetings', path: '/occasions', category: 'CRM', icon: Gift, color: '#ec4899', keywords: ['birthday', 'anniversary', 'occasions', 'greetings', 'wishes', 'festival', 'sms wishes'] },
  { id: 'customer-passbook', title: 'Digital Passbook Settings', path: '/whatsapp-suite/passbook', category: 'CRM', icon: Smartphone, color: '#06b6d4', keywords: ['passbook', 'customer passbook', 'online ledger link', 'digital portal', 'customer login'] },

  // System & Settings
  { id: 'settings', title: 'System Settings & Cloud Sync', path: '/settings', category: 'System', icon: Settings, color: '#64748b', keywords: ['settings', 'configuration', 'backup', 'data path', 'cloud sync', 'token', 'system health', 'bds watcher'] },
  { id: 'government-report', title: 'Government Fertilizer / Seed Report', path: '/government-report', category: 'Industry', icon: Landmark, color: '#10b981', keywords: ['government report', 'fertilizer', 'khat kharedi', 'agri report', 'seed register', 'subsidy'] },
  { id: 'crop-scheduler', title: 'Crop Advisory & Weather Alerts', path: '/crop-scheduler', category: 'Industry', icon: Leaf, color: '#10b981', keywords: ['crop scheduler', 'crop advisory', 'farming advice', 'weather alerts', 'pesticide', 'spray'] },
];

const TYPE_COLORS = {
  SALES: '#10b981',
  PURCHASE: '#3b82f6',
  RECEIPT: '#8b5cf6',
  PAYMENT: '#f59e0b',
  SALES_RETURN: '#ef4444',
  PURCHASE_RETURN: '#f97316',
  CREDIT_NOTE: '#06b6d4',
  DEBIT_NOTE: '#ec4899',
  CONTRA: '#64748b',
  JOURNAL: '#64748b',
};

function fmtCur(n) {
  if (n === null || n === undefined || isNaN(n)) return 'Rs.0';
  const num = Number(n);
  const isNeg = num < 0;
  const abs = Math.abs(num);
  let formatted = '';
  if (abs >= 10000000) formatted = `Rs.${(abs / 10000000).toFixed(1)}Cr`;
  else if (abs >= 100000) formatted = `Rs.${(abs / 100000).toFixed(1)}L`;
  else if (abs >= 1000) formatted = `Rs.${(abs / 1000).toFixed(1)}K`;
  else formatted = `Rs.${abs.toFixed(0)}`;
  return isNeg ? `-${formatted}` : formatted;
}

function fmtDate(d) {
  if (!d) return '';
  return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: '2-digit' });
}

function HighlightText({ text, query }) {
  if (!text) return null;
  const str = String(text);
  if (!query) return <span>{str}</span>;
  const cleanQ = query.replace(/^[@*#!>/]\s*/, '').trim();
  if (cleanQ.length === 0) return <span>{str}</span>;

  const escaped = cleanQ.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = str.split(new RegExp(`(${escaped})`, 'gi'));

  return (
    <span>
      {parts.map((part, i) =>
        part.toLowerCase() === cleanQ.toLowerCase() ? (
          <mark
            key={i}
            style={{
              background: 'rgba(59, 130, 246, 0.28)',
              color: 'var(--accent-primary)',
              borderRadius: '2px',
              padding: '0 2px',
              fontWeight: 700
            }}
          >
            {part}
          </mark>
        ) : (
          part
        )
      )}
    </span>
  );
}

function getPrefixInfo(q) {
  if (!q) return null;
  const trimmed = q.trim();
  if (trimmed.startsWith('@')) return { prefix: '@', type: 'customer', label: 'Customers', bg: 'rgba(59,130,246,0.18)', color: '#3b82f6' };
  if (trimmed.startsWith('*') || trimmed.startsWith('!')) return { prefix: trimmed[0], type: 'item', label: 'Products', bg: 'rgba(16,185,129,0.18)', color: '#10b981' };
  if (trimmed.startsWith('#')) return { prefix: '#', type: 'voucher', label: 'Vouchers', bg: 'rgba(139,92,246,0.18)', color: '#8b5cf6' };
  if (trimmed.startsWith('>') || trimmed.startsWith('/') || trimmed.startsWith('?')) return { prefix: trimmed[0], type: 'function', label: 'Software Functions', bg: 'rgba(236,72,153,0.18)', color: '#ec4899' };
  return null;
}

function SectionHeader({ icon, title, count, rightAction }) {
  return (
    <div style={{
      padding: '0.6rem 1rem 0.3rem', display: 'flex', alignItems: 'center', gap: '0.5rem',
      borderBottom: '1px solid var(--glass-border-subtle)', background: 'var(--bg-card)'
    }}>
      <span style={{ color: 'var(--text-secondary)' }}>{icon}</span>
      <span style={{ fontSize: '0.7rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-secondary)' }}>{title}</span>
      {count !== undefined && (
        <span style={{ marginLeft: 'auto', fontSize: '0.68rem', color: 'var(--text-tertiary)', background: 'var(--glass-border-subtle)', padding: '0.1rem 0.4rem', borderRadius: '9999px' }}>{count}</span>
      )}
      {rightAction && <div style={{ marginLeft: 'auto' }}>{rightAction}</div>}
    </div>
  );
}

const clientSearchCache = new Map();
const CLIENT_CACHE_TTL = 60 * 1000;

export default function GlobalSearch({ companyId, financialYearId }) {
  const navigate = useNavigate();
  const ledger = useLedger();
  const { selectedCompany } = useAuth();
  const softwareKey = getSoftwareMeta(selectedCompany)?.key || 'BUSY';
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [recentSearches, setRecentSearches] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(RECENT_SEARCHES_KEY) || '[]');
    } catch (_) {
      return [];
    }
  });

  const inputRef = useRef(null);
  const dropdownRef = useRef(null);
  const timerRef = useRef(null);
  const abortControllerRef = useRef(null);
  const activeItemRef = useRef(null);

  const prefixInfo = getPrefixInfo(query);

  // Match software functions locally from catalog
  const matchedFunctions = useMemo(() => {
    if (!query.trim()) return [];
    const rawClean = query.replace(/^[@*#!>/]\s*/, '').toLowerCase().trim();
    if (!rawClean) return [];
    // If prefix is specified and it's not a function prefix, return empty
    if (prefixInfo && prefixInfo.type !== 'function') return [];

    return SOFTWARE_FUNCTIONS
      .filter(fn => {
        const isWebPortalEntry =
          fn.category === 'Busy On Web' ||
          fn.category === 'Tally On Web' ||
          String(fn.path || '').startsWith('/busy-on-web') ||
          String(fn.path || '').startsWith('/tally-on-web');
        if (isWebPortalEntry) {
          if (softwareKey !== 'BUSY' && softwareKey !== 'TALLY') return false;
          if (softwareKey === 'BUSY' && fn.id === 'tally-on-web') return false;
        }
        const matchTitle = fn.title.toLowerCase().includes(rawClean);
        const matchCategory = fn.category.toLowerCase().includes(rawClean);
        const matchKeywords = fn.keywords && fn.keywords.some(k => k.toLowerCase().includes(rawClean));
        return matchTitle || matchCategory || matchKeywords;
      })
      .map(fn => (
        softwareKey === 'TALLY' && String(fn.path || '').startsWith('/busy-on-web')
          ? {
              ...fn,
              category: 'Tally On Web',
              title: fn.title.replace('(BUSY)', '(Tally)'),
              path: fn.path.replace('/busy-on-web', '/tally-on-web')
            }
          : fn
      ))
      .slice(0, 8);
  }, [query, prefixInfo, softwareKey]);

  const rawCustomers = results?.customers || [];
  const rawItems = results?.items || [];
  const rawVouchers = results?.vouchers || [];

  // Filter based on prefix
  const customers = prefixInfo ? (prefixInfo.type === 'customer' ? rawCustomers : []) : rawCustomers;
  const items = prefixInfo ? (prefixInfo.type === 'item' ? rawItems : []) : rawItems;
  const vouchers = prefixInfo ? (prefixInfo.type === 'voucher' ? rawVouchers : []) : rawVouchers;

  const total = matchedFunctions.length + customers.length + items.length + vouchers.length;
  const errorMsg = results?._error || results?.error;
  const isEmpty = (results || (prefixInfo && prefixInfo.type === 'function')) && !errorMsg && total === 0;

  const saveToHistory = useCallback((entry) => {
    try {
      setRecentSearches(prev => {
        const filtered = prev.filter(x => !(x.id === entry.id && x.type === entry.type));
        const updated = [entry, ...filtered].slice(0, 6);
        localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(updated));
        return updated;
      });
    } catch (_) {}
  }, []);

  const clearHistory = useCallback(() => {
    try {
      localStorage.removeItem(RECENT_SEARCHES_KEY);
      setRecentSearches([]);
    } catch (_) {}
  }, []);

  const openFunction = useCallback((fn) => {
    if (!fn) return;
    saveToHistory({
      type: 'function',
      id: fn.id,
      title: fn.title,
      subtitle: `${fn.category} Module`,
      data: fn
    });
    navigate(fn.path);
    setOpen(false);
    setQuery('');
    setSelectedIndex(-1);
  }, [navigate, saveToHistory]);

  const openCustomer = useCallback((c) => {
    if (!c) return;
    const code = c.accountCode || c.masterCode || c.id;
    const name = c.name || c.partyName || '';
    saveToHistory({
      type: 'customer',
      id: code,
      title: name,
      subtitle: c.mobileNo || (c.isBillingCustomer ? 'Billing Party' : 'Customer Account'),
      data: c
    });

    if (c.isBillingCustomer) {
      if (c.billCount === 1 && c.voucherId && ledger?.openVoucher) {
        ledger.openVoucher(c.voucherId);
      } else if (ledger?.openPartyLedger) {
        const isCashCode = code && (String(code) === '1' || String(code).toLowerCase().includes('cash'));
        const effectiveCode = (code && !String(code).startsWith('BILL_') && !isCashCode) ? String(code) : null;
        ledger.openPartyLedger(effectiveCode, name, { mobileNo: c.mobileNo, address: c.address });
      }
    } else if (ledger?.openPartyLedger && code) {
      ledger.openPartyLedger(String(code), name, { mobileNo: c.mobileNo, address: c.address });
    }
    setOpen(false);
    setQuery('');
    setSelectedIndex(-1);
  }, [ledger, saveToHistory]);

  const openItem = useCallback((i) => {
    if (!i) return;
    const code = i.itemCode || i.id || i.code;
    const name = i.name || i.itemName || i.title || '';
    saveToHistory({
      type: 'item',
      id: code,
      title: name,
      subtitle: i.parentGrp || 'Inventory Product',
      data: i
    });

    if (ledger?.openItemLedger && code) {
      ledger.openItemLedger(String(code), name);
    }
    setOpen(false);
    setQuery('');
    setSelectedIndex(-1);
  }, [ledger, saveToHistory]);

  const openVoucher = useCallback((v) => {
    if (!v) return;
    const id = v.id || v.voucherId;
    saveToHistory({
      type: 'voucher',
      id,
      title: `#${v.vchNo || id}`,
      subtitle: `${v.type || 'VOUCHER'} • ${v.partyName || 'Cash'} • ${fmtCur(v.totalAmt)}`,
      data: v
    });

    if (ledger?.openVoucher && id) {
      ledger.openVoucher(id);
    }
    setOpen(false);
    setQuery('');
    setSelectedIndex(-1);
  }, [ledger, saveToHistory]);

  // Flatten items for unified keyboard navigation
  const flatNavItems = useMemo(() => {
    if (!query.trim()) {
      const itemsList = [];
      recentSearches.forEach((rec, idx) => {
        itemsList.push({
          key: `rec_${rec.id || idx}`,
          type: rec.type,
          data: rec.data,
          action: () => {
            if (rec.type === 'customer') openCustomer(rec.data);
            else if (rec.type === 'item') openItem(rec.data);
            else if (rec.type === 'voucher') openVoucher(rec.data);
            else if (rec.type === 'function') openFunction(rec.data);
          }
        });
      });
      QUICK_DESTINATIONS.forEach((dest, idx) => {
        itemsList.push({
          key: `dest_${idx}`,
          type: 'navigation',
          data: dest,
          action: () => {
            navigate(dest.path);
            setOpen(false);
            setSelectedIndex(-1);
          }
        });
      });
      return itemsList;
    }

    if ((!results && matchedFunctions.length === 0) || errorMsg) return [];
    const list = [];
    matchedFunctions.forEach((fn, idx) => list.push({ key: `fn_${fn.id || idx}`, type: 'function', data: fn, action: () => openFunction(fn) }));
    if (results && !errorMsg) {
      customers.forEach((c, idx) => list.push({ key: `c_${idx}`, type: 'customer', data: c, action: () => openCustomer(c) }));
      items.forEach((it, idx) => list.push({ key: `i_${idx}`, type: 'item', data: it, action: () => openItem(it) }));
      vouchers.forEach((v, idx) => list.push({ key: `v_${idx}`, type: 'voucher', data: v, action: () => openVoucher(v) }));
    }
    return list;
  }, [query, recentSearches, results, errorMsg, matchedFunctions, customers, items, vouchers, openCustomer, openItem, openVoucher, openFunction, navigate]);

  const runSearch = useCallback(async (q) => {
    const pfx = getPrefixInfo(q);
    // If searching functions specifically, no backend network request needed
    if (pfx && pfx.type === 'function') {
      setResults({ customers: [], items: [], vouchers: [] });
      setOpen(true);
      setSelectedIndex(-1);
      return;
    }

    const rawClean = (q || '').replace(/^[@*#!>/]\s*/, '').trim();
    if (!rawClean || rawClean.length < 2) {
      setResults(null);
      if (!matchedFunctions.length) {
        setOpen(false);
        setSelectedIndex(-1);
      }
      return;
    }

    const cacheKey = `${companyId || 'all'}_${financialYearId || 'all'}_${rawClean.toLowerCase()}`;
    const cached = clientSearchCache.get(cacheKey);
    if (cached && (Date.now() - cached.time < CLIENT_CACHE_TTL)) {
      setResults(cached.data);
      setLoading(false);
      setOpen(true);
      setSelectedIndex(-1);
      return;
    }

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setLoading(true);
    try {
      const params = new URLSearchParams({ q: rawClean });
      if (companyId) params.append('companyId', companyId);
      if (financialYearId && financialYearId !== 'all' && financialYearId !== 'ALL') {
        params.append('financialYearId', financialYearId);
      }

      const url = `/api/dashboards/search?${params.toString()}`;
      const res = await fetch(url, { signal: controller.signal });
      const data = await res.json();
      clientSearchCache.set(cacheKey, { time: Date.now(), data });
      if (clientSearchCache.size > 120) {
        clientSearchCache.delete(clientSearchCache.keys().next().value);
      }
      setResults(data);
      setOpen(true);
      setSelectedIndex(-1);
    } catch (err) {
      if (err.name === 'AbortError') return;
      setResults({ _error: String(err.message || 'Network error') });
      setOpen(true);
      setSelectedIndex(-1);
    } finally {
      setLoading(false);
    }
  }, [companyId, financialYearId, matchedFunctions.length]);

  function handleChange(e) {
    const val = e.target.value;
    setQuery(val);
    clearTimeout(timerRef.current);
    if (!val.trim()) {
      if (abortControllerRef.current) abortControllerRef.current.abort();
      setResults(null);
      setOpen(false);
      setSelectedIndex(-1);
      return;
    }
    const pfx = getPrefixInfo(val);
    if (pfx && pfx.type === 'function') {
      setOpen(true);
      setSelectedIndex(-1);
      return;
    }
    setOpen(true);
    timerRef.current = setTimeout(() => runSearch(val), 280);
  }

  function handleClear() {
    clearTimeout(timerRef.current);
    if (abortControllerRef.current) abortControllerRef.current.abort();
    setQuery('');
    setResults(null);
    setOpen(false);
    setSelectedIndex(-1);
    inputRef.current?.focus();
  }

  function handleKeyDown(e) {
    if (e.key === 'ArrowDown') {
      if (!open && results) {
        setOpen(true);
        return;
      }
      if (flatNavItems.length === 0) return;
      e.preventDefault();
      setSelectedIndex(prev => (prev + 1 < flatNavItems.length ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      if (flatNavItems.length === 0) return;
      e.preventDefault();
      setSelectedIndex(prev => (prev - 1 >= 0 ? prev - 1 : flatNavItems.length - 1));
    } else if (e.key === 'Enter') {
      if (selectedIndex >= 0 && selectedIndex < flatNavItems.length) {
        e.preventDefault();
        flatNavItems[selectedIndex].action();
      }
    } else if (e.key === 'Escape') {
      setOpen(false);
      setSelectedIndex(-1);
      inputRef.current?.blur();
    }
  }

  // Scroll highlighted item into view automatically
  useEffect(() => {
    if (activeItemRef.current) {
      activeItemRef.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [selectedIndex]);

  // Click outside listener
  useEffect(() => {
    function onMousedown(e) {
      if (!dropdownRef.current?.contains(e.target) && !inputRef.current?.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', onMousedown);
    return () => document.removeEventListener('mousedown', onMousedown);
  }, []);

  // Keyboard shortcut Ctrl+K / Cmd+K
  useEffect(() => {
    function onKey(e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
        setOpen(true);
      }
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    return () => {
      clearTimeout(timerRef.current);
      if (abortControllerRef.current) abortControllerRef.current.abort();
    };
  }, []);

  // Compute row indexes for selection styling
  let globalCounter = -1;

  return (
    <div style={{ position: 'relative', width: '100%', maxWidth: '100%' }}>
      {/* Search Bar */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: '0.45rem',
        background: 'var(--glass-bg-active)',
        border: open ? '1px solid var(--accent-primary)' : 'var(--border-subtle)',
        borderRadius: '9999px', padding: '0 0.85rem',
        boxShadow: open ? '0 0 0 2px rgba(59,130,246,0.25)' : 'var(--shadow-sm)',
        transition: 'border-color 0.2s, box-shadow 0.2s',
        height: '34px'
      }}>
        {loading
          ? <div style={{ width: 15, height: 15, borderRadius: '50%', border: '2px solid rgba(59,130,246,0.3)', borderTopColor: '#3b82f6', animation: 'gs-spin 0.7s linear infinite', flexShrink: 0 }} />
          : <Search size={15} color="var(--accent-primary)" style={{ flexShrink: 0 }} />
        }

        {/* Active Prefix Indicator Pill */}
        {prefixInfo && (
          <span style={{
            fontSize: '0.62rem',
            fontWeight: 700,
            padding: '0.12rem 0.45rem',
            borderRadius: '9999px',
            background: prefixInfo.bg,
            color: prefixInfo.color,
            textTransform: 'uppercase',
            letterSpacing: '0.04em',
            flexShrink: 0,
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.2rem'
          }}>
            {prefixInfo.prefix} {prefixInfo.label}
          </span>
        )}

        <input
          ref={inputRef}
          type="text"
          autoComplete="off"
          value={query}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onFocus={() => setOpen(true)}
          placeholder={prefixInfo ? `Search within ${prefixInfo.label.toLowerCase()}...` : "Search customer (@), item (*), voucher (#), or function (>)..."}
          style={{
            flex: 1, background: 'transparent', border: 'none', outline: 'none',
            color: 'var(--text-primary)', fontSize: '0.8rem',
            fontFamily: 'inherit', fontWeight: 500, minWidth: 0,
          }}
        />
        {query
          ? <button onClick={handleClear} style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', padding: '2px', display: 'flex', alignItems: 'center' }} title="Clear search"><X size={14} /></button>
          : <kbd style={{ fontSize: '0.62rem', color: 'var(--text-tertiary)', background: 'var(--glass-border-subtle)', border: '1px solid var(--border-subtle)', borderRadius: '10px', padding: '0.1rem 0.45rem', fontFamily: 'monospace', whiteSpace: 'nowrap' }}>Ctrl K</kbd>
        }
      </div>

      {/* Dropdown */}
      {open && (
        <div ref={dropdownRef} style={{
          position: 'absolute', top: 'calc(100% + 8px)', left: 0, right: 0, zIndex: 99999,
          background: 'var(--bg-elevated)', border: '1px solid var(--glass-border)',
          borderRadius: '1rem', overflow: 'hidden',
          boxShadow: '0 24px 64px rgba(0,0,0,0.7)',
          maxHeight: 'min(75vh, 520px)',
          display: 'flex', flexDirection: 'column'
        }}>
          {/* RECENT SEARCHES OR QUICK COMMAND PALETTE VIEW (when input is focused and query is empty) */}
          {!query.trim() && (
            <div style={{ overflowY: 'auto', flex: 1, scrollbarWidth: 'thin' }}>
              {recentSearches.length > 0 && (
                <div>
                  <SectionHeader 
                    icon={<Clock size={13} />} 
                    title="Recent Activity" 
                    rightAction={
                      <button 
                        onClick={(e) => { e.stopPropagation(); clearHistory(); }}
                        style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', fontSize: '0.68rem', cursor: 'pointer', fontWeight: 600, padding: '0.1rem 0.3rem' }}
                        onMouseEnter={(e) => e.currentTarget.style.color = 'var(--accent-danger)'}
                        onMouseLeave={(e) => e.currentTarget.style.color = 'var(--text-tertiary)'}
                      >
                        Clear History
                      </button>
                    }
                  />
                  {recentSearches.map((rec, idx) => {
                    globalCounter++;
                    const isSelected = selectedIndex === globalCounter;
                    return (
                      <button
                        key={`rec_${rec.id || idx}`}
                        ref={isSelected ? activeItemRef : null}
                        onClick={() => {
                          if (rec.type === 'customer') openCustomer(rec.data);
                          else if (rec.type === 'item') openItem(rec.data);
                          else if (rec.type === 'voucher') openVoucher(rec.data);
                          else if (rec.type === 'function') openFunction(rec.data);
                        }}
                        style={{
                          width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                          gap: '0.75rem', padding: '0.55rem 1rem',
                          background: isSelected ? 'rgba(59, 130, 246, 0.12)' : 'none',
                          border: 'none', borderBottom: '1px solid var(--glass-border-subtle)',
                          cursor: 'pointer', textAlign: 'left', color: 'inherit',
                          transition: 'background 0.15s'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', flex: 1, minWidth: 0 }}>
                          <div style={{ 
                            width: 28, height: 28, borderRadius: '50%', 
                            background: rec.type === 'customer' ? 'rgba(59,130,246,0.15)' : rec.type === 'item' ? 'rgba(16,185,129,0.15)' : rec.type === 'function' ? 'rgba(236,72,153,0.15)' : 'rgba(139,92,246,0.15)',
                            color: rec.type === 'customer' ? '#3b82f6' : rec.type === 'item' ? '#10b981' : rec.type === 'function' ? '#ec4899' : '#8b5cf6',
                            display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.75rem', fontWeight: 700, flexShrink: 0 
                          }}>
                            {rec.type === 'customer' ? <User size={13} /> : rec.type === 'item' ? <Package size={13} /> : rec.type === 'function' ? <Zap size={13} /> : <FileText size={13} />}
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontWeight: 600, fontSize: '0.84rem', color: isSelected ? 'var(--accent-primary)' : 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {rec.title}
                            </div>
                            <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {rec.subtitle}
                            </div>
                          </div>
                        </div>
                        <span style={{ fontSize: '0.62rem', textTransform: 'uppercase', color: 'var(--text-tertiary)', background: 'var(--glass-border-subtle)', padding: '0.1rem 0.35rem', borderRadius: '4px', letterSpacing: '0.04em', fontWeight: 600 }}>
                          {rec.type}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Quick Navigation Commands */}
              <div>
                <SectionHeader icon={<Compass size={13} />} title="Quick Navigation" />
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '0.35rem', padding: '0.5rem 0.75rem' }}>
                  {QUICK_DESTINATIONS.map((dest, idx) => {
                    globalCounter++;
                    const isSelected = selectedIndex === globalCounter;
                    const DestIcon = dest.icon;
                    return (
                      <button
                        key={`dest_${idx}`}
                        ref={isSelected ? activeItemRef : null}
                        onClick={() => {
                          navigate(dest.path);
                          setOpen(false);
                          setSelectedIndex(-1);
                        }}
                        style={{
                          display: 'flex', alignItems: 'center', gap: '0.55rem',
                          padding: '0.5rem 0.65rem',
                          background: isSelected ? 'rgba(59, 130, 246, 0.15)' : 'var(--bg-secondary)',
                          border: isSelected ? '1px solid var(--accent-primary)' : '1px solid var(--glass-border-subtle)',
                          borderRadius: '0.5rem',
                          cursor: 'pointer', textAlign: 'left', color: 'inherit',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        <div style={{
                          width: 28, height: 28, borderRadius: '0.4rem',
                          background: `${dest.color}18`,
                          color: dest.color,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          flexShrink: 0
                        }}>
                          <DestIcon size={14} />
                        </div>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {dest.label}
                          </div>
                          <div style={{ fontSize: '0.67rem', color: 'var(--text-tertiary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {dest.desc}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Clickable Prefix Discovery Footer */}
              <div style={{ padding: '0.5rem 1rem', background: 'var(--bg-card)', borderTop: '1px solid var(--glass-border-subtle)', fontSize: '0.72rem', color: 'var(--text-tertiary)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                <span style={{ fontWeight: 500 }}>Filter by prefix:</span>
                <div style={{ display: 'flex', gap: '0.35rem' }}>
                  {[
                    { prefix: '@ ', label: 'Customers', color: '#3b82f6' },
                    { prefix: '* ', label: 'Products', color: '#10b981' },
                    { prefix: '# ', label: 'Vouchers', color: '#8b5cf6' },
                    { prefix: '> ', label: 'Functions', color: '#ec4899' }
                  ].map(p => (
                    <button
                      key={p.prefix}
                      onClick={() => {
                        setQuery(p.prefix);
                        inputRef.current?.focus();
                      }}
                      style={{
                        background: 'var(--bg-secondary)',
                        border: '1px solid var(--glass-border-subtle)',
                        borderRadius: '0.35rem',
                        padding: '0.15rem 0.45rem',
                        fontSize: '0.7rem',
                        cursor: 'pointer',
                        color: 'var(--text-secondary)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.25rem'
                      }}
                    >
                      <strong style={{ color: p.color }}>{p.prefix.trim()}</strong> {p.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {errorMsg && (
            <div style={{ padding: '1.5rem', textAlign: 'center', color: '#ef4444', fontSize: '0.85rem' }}>
              <strong>Search error:</strong> {errorMsg}
            </div>
          )}

          {isEmpty && (
            <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
              No results for <strong style={{ color: 'var(--text-primary)' }}>"{query}"</strong>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginTop: '0.35rem' }}>
                Tip: Type <strong style={{ color: '#3b82f6' }}>@</strong> for Customers, <strong style={{ color: '#10b981' }}>*</strong> for Products, <strong style={{ color: '#8b5cf6' }}>#</strong> for Vouchers, or <strong style={{ color: '#ec4899' }}>&gt;</strong> for Functions
              </div>
            </div>
          )}

          {!errorMsg && total > 0 && (
            <div style={{ overflowY: 'auto', flex: 1, scrollbarWidth: 'thin' }}>
              {matchedFunctions.length > 0 && (
                <div>
                  <SectionHeader icon={<Zap size={13} />} title="Software Functions & Pages" count={matchedFunctions.length} />
                  {matchedFunctions.map((fn, idx) => {
                    globalCounter++;
                    const isSelected = selectedIndex === globalCounter;
                    const FnIcon = fn.icon || Compass;
                    return (
                      <button
                        key={`fn_${fn.id || idx}`}
                        ref={isSelected ? activeItemRef : null}
                        onClick={() => openFunction(fn)}
                        style={{
                          width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                          gap: '0.75rem', padding: '0.65rem 1rem',
                          background: isSelected ? 'rgba(236, 72, 153, 0.12)' : 'none',
                          border: 'none', borderBottom: '1px solid var(--glass-border-subtle)',
                          cursor: 'pointer', textAlign: 'left', color: 'inherit',
                          transition: 'background 0.15s'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', flex: 1, minWidth: 0 }}>
                          <div style={{
                            width: 34, height: 34, borderRadius: '0.5rem',
                            background: `${fn.color}18`,
                            color: fn.color,
                            border: `1px solid ${fn.color}33`,
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            flexShrink: 0
                          }}>
                            <FnIcon size={16} />
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                              <span style={{ fontWeight: 600, fontSize: '0.875rem', color: isSelected ? 'var(--accent-primary)' : 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                <HighlightText text={fn.title} query={query} />
                              </span>
                              <span style={{
                                fontSize: '0.6rem',
                                fontWeight: 700,
                                padding: '0.1rem 0.4rem',
                                borderRadius: '0.3rem',
                                background: `${fn.color}15`,
                                color: fn.color,
                                border: `1px solid ${fn.color}30`,
                                textTransform: 'uppercase',
                                letterSpacing: '0.04em',
                                flexShrink: 0
                              }}>
                                {fn.category}
                              </span>
                            </div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: '0.1rem' }}>
                              {fn.keywords?.slice(0, 4).join(' • ')}
                            </div>
                          </div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexShrink: 0, color: 'var(--text-tertiary)', fontSize: '0.72rem' }}>
                          <span style={{ fontSize: '0.65rem', background: 'var(--glass-border-subtle)', padding: '0.15rem 0.4rem', borderRadius: '4px', fontFamily: 'monospace' }}>
                            {fn.path.split('?')[0]}
                          </span>
                          <CornerDownLeft size={12} />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
              {customers.length > 0 && (
                <div>
                  <SectionHeader icon={<User size={13} />} title="Customers / Billing Parties" count={customers.length} />
                  {customers.map((c, idx) => {
                    globalCounter++;
                    const isSelected = selectedIndex === globalCounter;
                    const rowKey = `cust_${c.accountCode || ''}_${c.voucherId || ''}_${idx}`;
                    return (
                      <button
                        key={rowKey}
                        ref={isSelected ? activeItemRef : null}
                        onClick={() => openCustomer(c)}
                        style={{
                          width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                          gap: '0.75rem', padding: '0.65rem 1rem',
                          background: isSelected ? 'rgba(59, 130, 246, 0.12)' : 'none',
                          border: 'none', borderBottom: '1px solid var(--glass-border-subtle)',
                          cursor: 'pointer', textAlign: 'left', color: 'inherit',
                          transition: 'background 0.15s'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', flex: 1, minWidth: 0 }}>
                          <div style={{ 
                            width: 34, height: 34, borderRadius: '50%', 
                            background: c.isBillingCustomer ? 'linear-gradient(135deg,#f59e0b,#ea580c)' : 'linear-gradient(135deg,#3b82f6,#8b5cf6)', 
                            display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.8rem', fontWeight: 700, flexShrink: 0, color: '#fff' 
                          }}>
                            {String(c.name || '').trim()[0]?.toUpperCase() || <User size={15} />}
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', overflow: 'hidden' }}>
                              <span style={{ fontWeight: 600, fontSize: '0.875rem', color: isSelected ? 'var(--accent-primary)' : 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                <HighlightText text={c.name || 'Unknown Party'} query={query} />
                              </span>
                              {c.isBillingCustomer && (
                                <span style={{
                                  fontSize: '0.58rem',
                                  fontWeight: 700,
                                  padding: '0.1rem 0.35rem',
                                  borderRadius: '0.3rem',
                                  background: 'rgba(245, 158, 11, 0.15)',
                                  color: '#f59e0b',
                                  border: '1px solid rgba(245, 158, 11, 0.3)',
                                  textTransform: 'uppercase',
                                  letterSpacing: '0.04em',
                                  flexShrink: 0
                                }}>
                                  Bill Customer
                                </span>
                              )}
                            </div>
                            <div style={{ display: 'flex', gap: '0.75rem', fontSize: '0.73rem', color: 'var(--text-secondary)', marginTop: '0.1rem' }}>
                              {c.mobileNo && <span style={{ display: 'flex', alignItems: 'center', gap: '0.2rem', color: 'var(--accent-primary)' }}><Phone size={10} /><HighlightText text={c.mobileNo} query={query} /></span>}
                              {c.address && <span style={{ display: 'flex', alignItems: 'center', gap: '0.2rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 360 }}><MapPin size={10} /><HighlightText text={c.address} query={query} /></span>}
                            </div>
                          </div>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.25rem', flexShrink: 0 }}>
                          {c.isBillingCustomer ? (
                            <>
                              <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#10b981' }}>
                                {fmtCur(c.totalSales)}
                              </div>
                              <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
                                {c.billCount} Bill{c.billCount > 1 ? 's' : ''} {c.lastVchNo ? `• #${c.lastVchNo}` : ''}
                              </div>
                            </>
                          ) : (
                            <>
                              {c.currentBalance !== undefined && (
                                <div style={{ fontSize: '0.85rem', fontWeight: 700, color: c.currentBalance > 0 ? '#10b981' : c.currentBalance < 0 ? '#ef4444' : 'var(--text-secondary)' }}>
                                  {fmtCur(Math.abs(c.currentBalance))} {c.currentBalance > 0 ? 'Dr' : c.currentBalance < 0 ? 'Cr' : ''}
                                </div>
                              )}
                              {c.totalSales > 0 && (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.2rem', color: 'var(--text-secondary)', fontSize: '0.72rem', fontWeight: 500 }}>
                                  <TrendingUp size={10} /> {fmtCur(c.totalSales)} Sales
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {items.length > 0 && (
                <div>
                  <SectionHeader icon={<Package size={13} />} title="Items / Products" count={items.length} />
                  {items.map((it, idx) => {
                    globalCounter++;
                    const isSelected = selectedIndex === globalCounter;
                    const rowKey = `item_${it.itemCode || it.id}_${idx}`;
                    return (
                      <button
                        key={rowKey}
                        ref={isSelected ? activeItemRef : null}
                        onClick={() => openItem(it)}
                        style={{
                          width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                          gap: '0.75rem', padding: '0.65rem 1rem',
                          background: isSelected ? 'rgba(59, 130, 246, 0.12)' : 'none',
                          border: 'none', borderBottom: '1px solid var(--glass-border-subtle)',
                          cursor: 'pointer', textAlign: 'left', color: 'inherit',
                          transition: 'background 0.15s'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', flex: 1, minWidth: 0 }}>
                          <div style={{ width: 34, height: 34, borderRadius: '0.5rem', background: 'rgba(16,185,129,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                            <Package size={16} color="#10b981" />
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontWeight: 600, fontSize: '0.875rem', color: isSelected ? 'var(--accent-primary)' : 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              <HighlightText text={it.name} query={query} />
                            </div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                              <HighlightText text={it.parentGrp || 'Item'} query={query} />
                            </div>
                          </div>
                        </div>
                        {it.currentStock !== undefined && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', flexShrink: 0, paddingLeft: '0.5rem' }}>
                            <div style={{ fontSize: '0.85rem', fontWeight: 700, color: it.currentStock > 0 ? '#10b981' : it.currentStock < 0 ? '#ef4444' : 'var(--text-secondary)' }}>
                              {it.currentStock}
                            </div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontWeight: 500 }}>Qty</div>
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {vouchers.length > 0 && (
                <div>
                  <SectionHeader icon={<FileText size={13} />} title="Vouchers" count={vouchers.length} />
                  {vouchers.map((v, idx) => {
                    globalCounter++;
                    const isSelected = selectedIndex === globalCounter;
                    const rowKey = `vch_${v.id || idx}`;
                    return (
                      <button
                        key={rowKey}
                        ref={isSelected ? activeItemRef : null}
                        onClick={() => openVoucher(v)}
                        style={{
                          width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                          gap: '0.75rem', padding: '0.65rem 1rem',
                          background: isSelected ? 'rgba(59, 130, 246, 0.12)' : 'none',
                          border: 'none', borderBottom: '1px solid var(--glass-border-subtle)',
                          cursor: 'pointer', textAlign: 'left', color: 'inherit',
                          transition: 'background 0.15s'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', flex: 1, minWidth: 0 }}>
                          <span style={{
                            fontSize: '0.62rem', fontWeight: 700, padding: '0.2rem 0.45rem',
                            borderRadius: '0.35rem', background: `${TYPE_COLORS[v.type] || '#64748b'}22`,
                            color: TYPE_COLORS[v.type] || '#94a3b8', border: `1px solid ${TYPE_COLORS[v.type] || '#64748b'}44`,
                            whiteSpace: 'nowrap', flexShrink: 0,
                          }}>{v.type?.replace(/_/g, ' ')}</span>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontWeight: 600, fontSize: '0.875rem', color: isSelected ? 'var(--accent-primary)' : 'var(--text-primary)' }}>
                              #<HighlightText text={v.vchNo} query={query} />
                            </div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              <HighlightText text={v.partyName || 'Cash'} query={query} />
                              {v.mobileNo ? <span> &bull; <HighlightText text={v.mobileNo} query={query} /></span> : ''}
                            </div>
                          </div>
                        </div>
                        <div style={{ textAlign: 'right', flexShrink: 0 }}>
                          <div style={{ fontWeight: 700, fontSize: '0.875rem', color: 'var(--text-primary)' }}>{fmtCur(v.totalAmt)}</div>
                          <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>{fmtDate(v.date)}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {!isEmpty && !errorMsg && total > 0 && (
            <div style={{
              padding: '0.5rem 1rem', borderTop: '1px solid var(--glass-border-subtle)',
              fontSize: '0.7rem', color: 'var(--text-tertiary)', display: 'flex', justifyContent: 'space-between',
              alignItems: 'center', background: 'var(--bg-card)'
            }}>
              <span>{total} result{total !== 1 ? 's' : ''}</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                Use <kbd style={{ background: 'var(--glass-border-subtle)', padding: '0.05rem 0.25rem', borderRadius: '4px' }}>↑</kbd> <kbd style={{ background: 'var(--glass-border-subtle)', padding: '0.05rem 0.25rem', borderRadius: '4px' }}>↓</kbd> to navigate, <CornerDownLeft size={11} /> Enter to open
              </span>
            </div>
          )}
        </div>
      )}

      <style>{`@keyframes gs-spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
