import React, { useState, useMemo, useRef, useEffect } from 'react';
import { 
  X, Printer, Send, CheckCircle2, Building2, 
  Phone, MapPin, Calendar, FileText, Check, Download,
  QrCode, Copy, Settings, ChevronDown, Layers, ShieldCheck,
  CreditCard, Sparkles, RefreshCw
} from 'lucide-react';
import QRCode from 'react-qr-code';
import toast from 'react-hot-toast';

// Indian Number to Words conversion function (Handles Crores, Lakhs, Thousands, Hundreds, Units, & Paise)
function numberToWordsIndian(amount) {
  if (!amount || isNaN(amount)) return 'Rupees Zero Only';
  const num = Math.abs(parseFloat(amount) || 0);
  const rupees = Math.floor(num);
  const paise = Math.round((num - rupees) * 100);

  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
    'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  function convertTwoDigits(n) {
    if (n < 20) return ones[n];
    return tens[Math.floor(n / 10)] + (n % 10 !== 0 ? ' ' + ones[n % 10] : '');
  }

  function convertThreeDigits(n) {
    let str = '';
    if (Math.floor(n / 100) > 0) {
      str += ones[Math.floor(n / 100)] + ' Hundred ';
      n = n % 100;
    }
    if (n > 0) {
      str += convertTwoDigits(n);
    }
    return str.trim();
  }

  if (rupees === 0 && paise === 0) return 'Rupees Zero Only';

  let result = '';
  const crore = Math.floor(rupees / 10000000);
  let remainder = rupees % 10000000;
  const lakh = Math.floor(remainder / 100000);
  remainder = remainder % 100000;
  const thousand = Math.floor(remainder / 1000);
  remainder = remainder % 1000;
  const hundred = remainder;

  if (crore > 0) result += (crore >= 100 ? convertThreeDigits(crore) : convertTwoDigits(crore)) + ' Crore ';
  if (lakh > 0) result += convertTwoDigits(lakh) + ' Lakh ';
  if (thousand > 0) result += convertTwoDigits(thousand) + ' Thousand ';
  if (hundred > 0) result += convertThreeDigits(hundred) + ' ';

  result = result.trim();
  let words = result ? 'Rupees ' + result : 'Rupees';

  if (paise > 0) {
    words += (result ? ' and ' : ' ') + convertTwoDigits(paise) + ' Paise';
  }

  return words + ' Only';
}

const INDIAN_STATES = {
  '01': 'Jammu & Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab', '04': 'Chandigarh',
  '05': 'Uttarakhand', '06': 'Haryana', '07': 'Delhi', '08': 'Rajasthan',
  '09': 'Uttar Pradesh', '10': 'Bihar', '11': 'Sikkim', '12': 'Arunachal Pradesh',
  '13': 'Nagaland', '14': 'Manipur', '15': 'Mizoram', '16': 'Tripura',
  '17': 'Meghalaya', '18': 'Assam', '19': 'West Bengal', '20': 'Jharkhand',
  '21': 'Odisha', '22': 'Chhattisgarh', '23': 'Madhya Pradesh', '24': 'Gujarat',
  '26': 'Dadra & Nagar Haveli', '27': 'Maharashtra', '29': 'Karnataka', '30': 'Goa',
  '31': 'Lakshadweep', '32': 'Kerala', '33': 'Tamil Nadu', '34': 'Puducherry',
  '35': 'Andaman & Nicobar', '36': 'Telangana', '37': 'Andhra Pradesh', '38': 'Ladakh'
};

const DEFAULT_BANK_SETTINGS = {
  bankName: '',
  accountNo: '',
  ifscCode: '',
  branch: '',
  upiId: '',
  terms: '1. Goods once sold will not be taken back.\n2. Interest @ 18% p.a. will be charged after due date.\n3. Certified that particulars are true and correct.\n4. Subject to local jurisdiction only.'
};

export default function InvoiceSlipModal({
  isOpen,
  onClose,
  billData,
  selectedCompany
}) {
  const [printFormat, setPrintFormat] = useState('A4'); // 'A4' | 'THERMAL_80MM' | 'THERMAL_58MM'
  const [copyType, setCopyType] = useState('ORIGINAL'); // 'ORIGINAL' | 'DUPLICATE' | 'TRIPLICATE'
  const [showSettings, setShowSettings] = useState(false);
  const [copied, setCopied] = useState(false);

  // Bank & Invoice Configuration (Persisted in localStorage)
  const [bankSettings, setBankSettings] = useState(() => {
    try {
      const saved = localStorage.getItem('busy_invoice_bank_settings');
      if (saved) return { ...DEFAULT_BANK_SETTINGS, ...JSON.parse(saved) };
    } catch (_) {}
    return DEFAULT_BANK_SETTINGS;
  });

  const printAreaRef = useRef(null);

  // Safe normalized bill reference so all hooks run unconditionally
  const data = billData || {};

  // Company details
  const compName = selectedCompany?.name || data.companyName || 'BusySync Business';
  const compGst = selectedCompany?.gstin || selectedCompany?.gstNo || data.companyGstin || '';
  const compAddress = selectedCompany?.address || '';
  const compPhone = selectedCompany?.phone || selectedCompany?.mobile || '';
  const compStateCode = (compGst && compGst.length >= 2) ? compGst.substring(0, 2) : '27';
  const compStateName = INDIAN_STATES[compStateCode] || 'Maharashtra';

  // Bill metadata
  const vchNo = data.vchNo || 'DRAFT';
  const billDate = data.date ? new Date(data.date).toLocaleDateString('en-IN') : new Date().toLocaleDateString('en-IN');
  const billTime = data.time || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const partyName = data.partyName || 'Cash Customer';
  const customerMobile = data.mobileNo || data.mobile || '';
  const partyAddress = data.address || data.partyAddress || 'Local Counter';
  const partyGst = data.gstin || data.gstNo || data.partyGst || '';
  const partyStateCode = partyGst && partyGst.length >= 2 ? partyGst.substring(0, 2) : compStateCode;
  const partyStateName = INDIAN_STATES[partyStateCode] || compStateName;
  const isIntraState = !partyGst || partyStateCode === compStateCode;

  // Normalized Line Items
  const items = (data.items || []).map((it, idx) => {
    const qty = parseFloat(it.qty) || 1;
    const price = parseFloat(it.price || it.rate) || 0;
    const mrp = parseFloat(it.mrp) || price;
    const discount = parseFloat(it.discount || 0);
    const taxRate = parseFloat(it.taxRate ?? it.gstRate ?? it.taxPercent ?? 18) || 0;
    const lineTotal = parseFloat(it.amount || it.total || (qty * price));
    const taxableAmt = parseFloat(it.taxableAmt || (lineTotal / (1 + (taxRate / 100)))) || lineTotal;
    const taxAmt = Math.max(0, lineTotal - taxableAmt);

    return {
      sNo: idx + 1,
      name: it.name || it.itemName || it.itemCode || `Item #${idx + 1}`,
      hsnCode: it.hsnCode || it.hsn || '2208',
      batchNo: it.batchNo || it.batchNumber || '',
      expiryDate: it.expiryDate || '',
      qty,
      unit: it.unit || 'PCS',
      price,
      mrp,
      discount,
      taxRate,
      taxableAmt,
      taxAmt,
      lineTotal
    };
  });

  const totalQty = items.reduce((s, it) => s + it.qty, 0);
  const taxableTotal = items.reduce((s, it) => s + it.taxableAmt, 0);
  const totalTaxAmt = items.reduce((s, it) => s + it.taxAmt, 0);
  const totalAmt = parseFloat(data.totalAmt || data.total || items.reduce((s, it) => s + it.lineTotal, 0)) || 0;
  const discountAmt = parseFloat(data.discountAmt || data.discount || 0);
  const freightAmt = parseFloat(data.freightAmt || 0);
  const roundOff = parseFloat(data.roundOff || (totalAmt - Math.round(totalAmt)));
  const sundryList = Array.isArray(data.billSundries) ? data.billSundries : (Array.isArray(data.billSundry?.list) ? data.billSundry.list : []);

  // Statutory HSN/SAC Summary
  const hsnSummary = useMemo(() => {
    const map = {};
    items.forEach(it => {
      const key = `${it.hsnCode}_${it.taxRate}`;
      if (!map[key]) {
        map[key] = {
          hsn: it.hsnCode,
          taxRate: it.taxRate,
          taxableValue: 0,
          cgstAmt: 0,
          sgstAmt: 0,
          igstAmt: 0,
          totalTax: 0
        };
      }
      map[key].taxableValue += it.taxableAmt;
      if (isIntraState) {
        const half = it.taxAmt / 2;
        map[key].cgstAmt += half;
        map[key].sgstAmt += half;
        map[key].totalTax += it.taxAmt;
      } else {
        map[key].igstAmt += it.taxAmt;
        map[key].totalTax += it.taxAmt;
      }
    });
    return Object.values(map);
  }, [items, isIntraState]);

  // Dynamic UPI String for instant Scan-to-Pay
  const upiPayString = useMemo(() => {
    const activeUpi = (bankSettings.upiId || '').trim();
    if (!activeUpi) return '';
    const cleanComp = encodeURIComponent(compName.replace(/[^\w\s]/gi, ''));
    const cleanInv = encodeURIComponent(`Bill-${vchNo}`);
    return `upi://pay?pa=${activeUpi}&pn=${cleanComp}&am=${totalAmt.toFixed(2)}&cu=INR&tn=${cleanInv}`;
  }, [bankSettings.upiId, compName, vchNo, totalAmt]);

  const copySubtitle = 
    copyType === 'ORIGINAL' ? 'Original for Recipient' :
    copyType === 'DUPLICATE' ? 'Duplicate for Transporter' : 'Triplicate for Supplier';

  const amountInWords = useMemo(() => numberToWordsIndian(totalAmt), [totalAmt]);

  const handleSaveBankSettings = () => {
    try {
      localStorage.setItem('busy_invoice_bank_settings', JSON.stringify(bankSettings));
      toast.success('Bank details & terms saved successfully!');
      setShowSettings(false);
    } catch (_) {}
  };

  // Direct Window Print with exact isolated CSS
  const handlePrint = () => {
    const printWindow = window.open('', '_blank', 'width=880,height=900');
    if (!printWindow) {
      window.print();
      return;
    }

    const htmlContent = printAreaRef.current?.innerHTML || '';

    const pageCss = printFormat === 'A4' ? `
      @page { size: A4 portrait; margin: 8mm; }
      body { width: 195mm; margin: 0 auto; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; font-size: 11px; color: #000; background: #fff; }
      table { border-collapse: collapse; width: 100%; }
      th, td { border: 1px solid #000; padding: 4px 6px; }
      .no-print { display: none !important; }
    ` : printFormat === 'THERMAL_80MM' ? `
      @page { size: 80mm auto; margin: 2mm 3mm; }
      body { width: 74mm; margin: 0 auto; font-family: 'Courier New', Courier, monospace; font-size: 11px; color: #000; background: #fff; }
      table { border-collapse: collapse; width: 100%; }
      th, td { padding: 2px 0; }
      .no-print { display: none !important; }
    ` : `
      @page { size: 58mm auto; margin: 1mm 2mm; }
      body { width: 52mm; margin: 0 auto; font-family: 'Courier New', Courier, monospace; font-size: 10px; color: #000; background: #fff; }
      table { border-collapse: collapse; width: 100%; }
      th, td { padding: 2px 0; }
      .no-print { display: none !important; }
    `;

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>${printFormat === 'A4' ? `Tax_Invoice_${vchNo}` : `POS_Slip_${vchNo}`}</title>
          <style>
            * { box-sizing: border-box; }
            ${pageCss}
          </style>
        </head>
        <body>
          ${htmlContent}
          <script>
            window.onload = function() {
              window.focus();
              setTimeout(function() {
                window.print();
                window.close();
              }, 300);
            };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  const handleSendWhatsApp = () => {
    const cleanMob = (customerMobile || '').replace(/\D/g, '');
    if (!cleanMob || cleanMob.length < 10) {
      toast.error('No valid 10-digit customer mobile found');
      return;
    }
    const formattedNumber = cleanMob.length === 10 ? `91${cleanMob}` : cleanMob;
    
    let itemsText = items.map((it, idx) => {
      const bText = it.batchNo ? ` (B: ${it.batchNo})` : '';
      return `${idx + 1}. *${it.name}*${bText} - ${it.qty} ${it.unit} x ₹${it.price.toFixed(2)} = ₹${it.lineTotal.toFixed(2)}`;
    }).join('\n');

    const msg = `*TAX INVOICE / BILL*\n*${compName}*\nGSTIN: ${compGst}\nInvoice No: *#${vchNo}*\nDate: ${billDate}\nCustomer: *${partyName}*\n\n*Items Purchased:*\n${itemsText}\n\n*Net Total: ₹${totalAmt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}*\n(${amountInWords})\n\n*Pay via UPI:* ${bankSettings.upiId}\nBank: ${bankSettings.bankName} | A/c: ${bankSettings.accountNo} | IFSC: ${bankSettings.ifscCode}\n\nThank you for your business!`;
    window.open(`https://wa.me/${formattedNumber}?text=${encodeURIComponent(msg)}`, '_blank');
  };

  const handleCopyText = () => {
    const textSummary = `TAX INVOICE #${vchNo}\n${compName}\nCustomer: ${partyName}\nDate: ${billDate}\nTotal: ₹${totalAmt.toFixed(2)}\nItems: ${items.length}\nUPI: ${bankSettings.upiId}`;
    navigator.clipboard.writeText(textSummary);
    setCopied(true);
    toast.success('Invoice summary copied to clipboard!');
    setTimeout(() => setCopied(false), 2000);
  };

  if (!isOpen || !billData) return null;

  return (
    <div 
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10000,
        background: 'rgba(0, 0, 0, 0.85)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem'
      }}
      onClick={onClose}
    >
      <div 
        className="content-card"
        style={{
          width: '100%',
          maxWidth: printFormat === 'A4' ? 920 : (printFormat === 'THERMAL_80MM' ? 520 : 440),
          maxHeight: '94vh',
          background: 'var(--bg-elevated, #1e293b)',
          border: '1px solid var(--border-subtle, #334155)',
          borderRadius: 'var(--radius-lg, 12px)',
          overflow: 'hidden',
          boxShadow: '0 25px 60px -15px rgba(0, 0, 0, 0.8)',
          display: 'flex',
          flexDirection: 'column',
          transition: 'max-width 0.2s ease'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Top Bar */}
        <div style={{
          padding: '0.75rem 1.25rem',
          borderBottom: '1px solid var(--border-subtle, #334155)',
          background: 'var(--bg-secondary, #0f172a)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.65rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <CheckCircle2 size={18} color="#10b981" />
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span style={{ fontSize: '0.92rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  Tax Invoice #{vchNo}
                </span>
                <span className="badge badge-success" style={{ fontSize: '0.65rem' }}>
                  Direct BDS Sync
                </span>
              </div>
              <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
                {items.length} items &bull; ₹{totalAmt.toLocaleString('en-IN', { minimumFractionDigits: 2 })} &bull; {partyName}
              </span>
            </div>
          </div>

          {/* Format Selector Pills */}
          <div style={{
            display: 'inline-flex',
            background: 'var(--bg-primary, #020617)',
            padding: '3px',
            borderRadius: '8px',
            border: '1px solid var(--border-subtle, #334155)',
            gap: '3px'
          }}>
            <button
              type="button"
              onClick={() => setPrintFormat('A4')}
              style={{
                background: printFormat === 'A4' ? 'var(--accent-primary, #6366f1)' : 'transparent',
                color: printFormat === 'A4' ? '#ffffff' : 'var(--text-secondary)',
                border: 'none',
                borderRadius: '6px',
                padding: '0.28rem 0.65rem',
                fontSize: '0.74rem',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.3rem'
              }}
            >
              <FileText size={12} /> A4 GST Tax Invoice
            </button>

            <button
              type="button"
              onClick={() => setPrintFormat('THERMAL_80MM')}
              style={{
                background: printFormat === 'THERMAL_80MM' ? 'var(--accent-primary, #6366f1)' : 'transparent',
                color: printFormat === 'THERMAL_80MM' ? '#ffffff' : 'var(--text-secondary)',
                border: 'none',
                borderRadius: '6px',
                padding: '0.28rem 0.65rem',
                fontSize: '0.74rem',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.3rem'
              }}
            >
              <Printer size={12} /> 3" (80mm) Slip
            </button>

            <button
              type="button"
              onClick={() => setPrintFormat('THERMAL_58MM')}
              style={{
                background: printFormat === 'THERMAL_58MM' ? 'var(--accent-primary, #6366f1)' : 'transparent',
                color: printFormat === 'THERMAL_58MM' ? '#ffffff' : 'var(--text-secondary)',
                border: 'none',
                borderRadius: '6px',
                padding: '0.28rem 0.65rem',
                fontSize: '0.74rem',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.3rem'
              }}
            >
              <Printer size={12} /> 2" (58mm) Slip
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            {printFormat === 'A4' && (
              <select
                value={copyType}
                onChange={(e) => setCopyType(e.target.value)}
                style={{
                  background: 'var(--bg-primary, #020617)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-subtle, #334155)',
                  borderRadius: '6px',
                  padding: '0.25rem 0.5rem',
                  fontSize: '0.72rem',
                  fontWeight: 600
                }}
              >
                <option value="ORIGINAL">Original (Recipient)</option>
                <option value="DUPLICATE">Duplicate (Transporter)</option>
                <option value="TRIPLICATE">Triplicate (Supplier)</option>
              </select>
            )}

            <button
              type="button"
              onClick={() => setShowSettings(!showSettings)}
              className="btn btn-ghost btn-sm"
              style={{ padding: '0.35rem', color: showSettings ? 'var(--accent-primary)' : 'var(--text-secondary)' }}
              title="Configure Bank Details & UPI QR"
            >
              <Settings size={15} />
            </button>

            <button
              type="button"
              onClick={onClose}
              className="btn btn-ghost btn-sm"
              style={{ padding: '0.35rem', color: 'var(--text-tertiary)' }}
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Bank & Invoice Settings Accordion */}
        {showSettings && (
          <div style={{
            padding: '0.85rem 1.25rem',
            background: 'var(--bg-primary, #020617)',
            borderBottom: '1px solid var(--border-subtle, #334155)',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: '0.75rem',
            fontSize: '0.75rem'
          }}>
            <div>
              <label style={{ display: 'block', color: 'var(--text-secondary)', marginBottom: 2 }}>Bank Name</label>
              <input
                type="text"
                value={bankSettings.bankName}
                onChange={(e) => setBankSettings({ ...bankSettings, bankName: e.target.value })}
                className="input input-sm"
                style={{ width: '100%', fontSize: '0.75rem' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', color: 'var(--text-secondary)', marginBottom: 2 }}>A/c Number</label>
              <input
                type="text"
                value={bankSettings.accountNo}
                onChange={(e) => setBankSettings({ ...bankSettings, accountNo: e.target.value })}
                className="input input-sm"
                style={{ width: '100%', fontSize: '0.75rem' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', color: 'var(--text-secondary)', marginBottom: 2 }}>IFSC Code</label>
              <input
                type="text"
                value={bankSettings.ifscCode}
                onChange={(e) => setBankSettings({ ...bankSettings, ifscCode: e.target.value })}
                className="input input-sm"
                style={{ width: '100%', fontSize: '0.75rem' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', color: 'var(--text-secondary)', marginBottom: 2 }}>UPI ID for QR Code</label>
              <input
                type="text"
                value={bankSettings.upiId}
                onChange={(e) => setBankSettings({ ...bankSettings, upiId: e.target.value })}
                className="input input-sm"
                style={{ width: '100%', fontSize: '0.75rem' }}
              />
            </div>
            <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.25rem' }}>
              <button
                type="button"
                onClick={handleSaveBankSettings}
                className="btn btn-primary btn-sm"
                style={{ fontSize: '0.72rem', padding: '0.3rem 0.75rem' }}
              >
                Save Bank Details
              </button>
            </div>
          </div>
        )}

        {/* Scrollable Printable Document Area */}
        <div style={{
          overflowY: 'auto',
          padding: '1.25rem',
          flex: 1,
          background: 'var(--bg-secondary, #0f172a)',
          display: 'flex',
          justifyContent: 'center'
        }}>
          <div ref={printAreaRef} style={{ width: '100%', display: 'flex', justifyContent: 'center' }}>
            
            {/* ═════════════════════════════════════════════════════════════════════ */}
            {/* MODE 1: A4 STANDARD GST TAX INVOICE                                 */}
            {/* ═════════════════════════════════════════════════════════════════════ */}
            {printFormat === 'A4' && (
              <div style={{
                background: '#ffffff',
                color: '#000000',
                width: '100%',
                maxWidth: 850,
                padding: '1.5rem',
                borderRadius: '6px',
                border: '1px solid #94a3b8',
                fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif',
                fontSize: '11px',
                lineHeight: 1.35
              }}>
                {/* Invoice Top Header */}
                <div style={{
                  border: '1.5px solid #000000',
                  borderBottom: 'none',
                  padding: '0.6rem 0.8rem',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center'
                }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: '1.15rem', fontWeight: 900, textTransform: 'uppercase', color: '#000000', letterSpacing: '0.02em' }}>
                      {compName}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: '#1e293b' }}>
                      {compAddress}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: '#1e293b', marginTop: 2 }}>
                      GSTIN: <strong>{compGst}</strong> &bull; State: <strong>{compStateName} ({compStateCode})</strong> &bull; Phone: {compPhone}
                    </div>
                  </div>

                  <div style={{ textAlign: 'right', minWidth: 220 }}>
                    <div style={{
                      display: 'inline-block',
                      border: '1.5px solid #000000',
                      padding: '0.2rem 0.75rem',
                      fontWeight: 900,
                      fontSize: '0.95rem',
                      letterSpacing: '0.05em',
                      textTransform: 'uppercase'
                    }}>
                      TAX INVOICE
                    </div>
                    <div style={{ fontSize: '0.72rem', fontWeight: 700, marginTop: 4, color: '#475569' }}>
                      ({copySubtitle})
                    </div>
                  </div>
                </div>

                {/* Invoice Metadata & Party Details Matrix */}
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: '1.2fr 1fr',
                  border: '1.5px solid #000000',
                  borderBottom: 'none'
                }}>
                  {/* Left Column: Billed To (Buyer) */}
                  <div style={{ padding: '0.5rem 0.8rem', borderRight: '1.5px solid #000000' }}>
                    <div style={{ fontSize: '0.68rem', fontWeight: 800, textTransform: 'uppercase', color: '#64748b', marginBottom: 2 }}>
                      Details of Receiver (Billed To):
                    </div>
                    <div style={{ fontSize: '0.88rem', fontWeight: 800, color: '#000000' }}>
                      {partyName}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: '#334155', margin: '2px 0' }}>
                      {partyAddress}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: '#334155' }}>
                      State: <strong>{partyStateName} ({partyStateCode})</strong> &bull; Phone: {customerMobile || '—'}
                    </div>
                    <div style={{ fontSize: '0.75rem', marginTop: 3 }}>
                      GSTIN / UIN: <strong>{partyGst || 'Unregistered (B2C)'}</strong>
                    </div>
                  </div>

                  {/* Right Column: Invoice Details */}
                  <div style={{ padding: '0.5rem 0.8rem', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#475569' }}>Invoice No:</span>
                      <strong style={{ fontSize: '0.88rem' }}>#{vchNo}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#475569' }}>Invoice Date:</span>
                      <strong>{billDate} {billTime}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#475569' }}>Place of Supply:</span>
                      <span>{partyStateName} ({partyStateCode})</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#475569' }}>Reverse Charge:</span>
                      <span>No</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#475569' }}>Payment Mode:</span>
                      <span style={{ fontWeight: 700, color: '#0284c7' }}>{billData.paymentMode || 'CREDIT'}</span>
                    </div>
                  </div>
                </div>

                {/* Items Table */}
                <table style={{ width: '100%', borderCollapse: 'collapse', border: '1.5px solid #000000', fontSize: '10px' }}>
                  <thead>
                    <tr style={{ background: '#f1f5f9', borderBottom: '1.5px solid #000000', textAlign: 'center' }}>
                      <th style={{ border: '1px solid #000', padding: '5px 4px', width: 28 }}>#</th>
                      <th style={{ border: '1px solid #000', padding: '5px 6px', textAlign: 'left' }}>Description of Goods / Services</th>
                      <th style={{ border: '1px solid #000', padding: '5px 4px', width: 55 }}>HSN/SAC</th>
                      <th style={{ border: '1px solid #000', padding: '5px 4px', width: 55 }}>Qty</th>
                      <th style={{ border: '1px solid #000', padding: '5px 4px', width: 55 }}>Unit</th>
                      <th style={{ border: '1px solid #000', padding: '5px 4px', width: 65 }}>Rate (₹)</th>
                      <th style={{ border: '1px solid #000', padding: '5px 4px', width: 75 }}>Taxable (₹)</th>
                      {isIntraState ? (
                        <>
                          <th style={{ border: '1px solid #000', padding: '5px 4px', width: 60 }}>CGST</th>
                          <th style={{ border: '1px solid #000', padding: '5px 4px', width: 60 }}>SGST</th>
                        </>
                      ) : (
                        <th style={{ border: '1px solid #000', padding: '5px 4px', width: 80 }}>IGST</th>
                      )}
                      <th style={{ border: '1px solid #000', padding: '5px 6px', width: 80, textAlign: 'right' }}>Total (₹)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((it, idx) => {
                      const cgstHalf = it.taxAmt / 2;
                      return (
                        <tr key={idx} style={{ borderBottom: '1px solid #e2e8f0' }}>
                          <td style={{ border: '1px solid #000', padding: '4px', textAlign: 'center' }}>{it.sNo}</td>
                          <td style={{ border: '1px solid #000', padding: '4px 6px', fontWeight: 600 }}>
                            {it.name}
                            {(it.batchNo || it.expiryDate) && (
                              <div style={{ fontSize: '9px', color: '#475569', fontWeight: 400 }}>
                                {it.batchNo && <span>Batch: {it.batchNo} </span>}
                                {it.expiryDate && <span>Exp: {new Date(it.expiryDate).toLocaleDateString('en-IN')}</span>}
                              </div>
                            )}
                          </td>
                          <td style={{ border: '1px solid #000', padding: '4px', textAlign: 'center', fontFamily: 'monospace' }}>{it.hsnCode}</td>
                          <td style={{ border: '1px solid #000', padding: '4px', textAlign: 'right', fontWeight: 700 }}>{it.qty}</td>
                          <td style={{ border: '1px solid #000', padding: '4px', textAlign: 'center' }}>{it.unit}</td>
                          <td style={{ border: '1px solid #000', padding: '4px', textAlign: 'right', fontFamily: 'monospace' }}>{it.price.toFixed(2)}</td>
                          <td style={{ border: '1px solid #000', padding: '4px', textAlign: 'right', fontFamily: 'monospace' }}>{it.taxableAmt.toFixed(2)}</td>
                          {isIntraState ? (
                            <>
                              <td style={{ border: '1px solid #000', padding: '4px', textAlign: 'right', fontFamily: 'monospace', fontSize: '9.5px' }}>
                                {cgstHalf.toFixed(2)}<br/><span style={{ fontSize: '8.5px', color: '#64748b' }}>({(it.taxRate/2)}%)</span>
                              </td>
                              <td style={{ border: '1px solid #000', padding: '4px', textAlign: 'right', fontFamily: 'monospace', fontSize: '9.5px' }}>
                                {cgstHalf.toFixed(2)}<br/><span style={{ fontSize: '8.5px', color: '#64748b' }}>({(it.taxRate/2)}%)</span>
                              </td>
                            </>
                          ) : (
                            <td style={{ border: '1px solid #000', padding: '4px', textAlign: 'right', fontFamily: 'monospace' }}>
                              {it.taxAmt.toFixed(2)} ({it.taxRate}%)
                            </td>
                          )}
                          <td style={{ border: '1px solid #000', padding: '4px 6px', textAlign: 'right', fontWeight: 700, fontFamily: 'monospace' }}>
                            {it.lineTotal.toFixed(2)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr style={{ background: '#f8fafc', fontWeight: 800, borderTop: '1.5px solid #000' }}>
                      <td colSpan={3} style={{ border: '1px solid #000', padding: '5px 6px', textAlign: 'right' }}>Total Quantity:</td>
                      <td style={{ border: '1px solid #000', padding: '5px 4px', textAlign: 'right' }}>{totalQty}</td>
                      <td></td>
                      <td style={{ border: '1px solid #000', padding: '5px 4px', textAlign: 'right' }}>Taxable:</td>
                      <td style={{ border: '1px solid #000', padding: '5px 4px', textAlign: 'right', fontFamily: 'monospace' }}>{taxableTotal.toFixed(2)}</td>
                      {isIntraState ? (
                        <>
                          <td style={{ border: '1px solid #000', padding: '5px 4px', textAlign: 'right', fontFamily: 'monospace' }}>{(totalTaxAmt / 2).toFixed(2)}</td>
                          <td style={{ border: '1px solid #000', padding: '5px 4px', textAlign: 'right', fontFamily: 'monospace' }}>{(totalTaxAmt / 2).toFixed(2)}</td>
                        </>
                      ) : (
                        <td style={{ border: '1px solid #000', padding: '5px 4px', textAlign: 'right', fontFamily: 'monospace' }}>{totalTaxAmt.toFixed(2)}</td>
                      )}
                      <td style={{ border: '1px solid #000', padding: '5px 6px', textAlign: 'right', fontFamily: 'monospace', fontSize: '11px' }}>
                        ₹{totalAmt.toFixed(2)}
                      </td>
                    </tr>
                  </tfoot>
                </table>

                {/* Amount in Words & Final Calculation Grid */}
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: '1.3fr 1fr',
                  border: '1.5px solid #000000',
                  borderTop: 'none'
                }}>
                  {/* Left: Amount Chargeable in Words */}
                  <div style={{ padding: '0.6rem 0.8rem', borderRight: '1.5px solid #000000' }}>
                    <div style={{ fontSize: '0.68rem', fontWeight: 800, textTransform: 'uppercase', color: '#64748b' }}>
                      Invoice Amount Chargeable (in words):
                    </div>
                    <div style={{ fontSize: '0.88rem', fontWeight: 800, color: '#000000', marginTop: 2 }}>
                      {amountInWords}
                    </div>
                  </div>

                  {/* Right: Sundries & Final Net Total */}
                  <div style={{ padding: '0.5rem 0.8rem', fontSize: '0.75rem', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                    {sundryList.length > 0 ? (
                      sundryList.map((s, idx) => (
                        <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', color: (s.amount < 0 || (s.name && s.name.toLowerCase().includes('discount'))) ? '#dc2626' : '#1e293b' }}>
                          <span>{s.name || `Sundry ${s.code || s.sundryCode}`}{s.rate ? ` (${s.rate}%)` : ''}:</span>
                          <span>{s.amount < 0 ? `-₹${Math.abs(s.amount).toFixed(2)}` : (s.name && s.name.toLowerCase().includes('discount') ? `-₹${Math.abs(s.amount).toFixed(2)}` : `+₹${Number(s.amount).toFixed(2)}`)}</span>
                        </div>
                      ))
                    ) : (
                      <>
                        {discountAmt > 0 && (
                          <div style={{ display: 'flex', justifyContent: 'space-between', color: '#dc2626' }}>
                            <span>Trade Discount:</span>
                            <span>-₹{discountAmt.toFixed(2)}</span>
                          </div>
                        )}
                        {freightAmt > 0 && (
                          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <span>Freight &amp; Cartage:</span>
                            <span>+₹{freightAmt.toFixed(2)}</span>
                          </div>
                        )}
                        {roundOff !== 0 && (
                          <div style={{ display: 'flex', justifyContent: 'space-between', color: '#475569' }}>
                            <span>Round Off:</span>
                            <span>{roundOff > 0 ? `+₹${roundOff.toFixed(2)}` : `-₹${Math.abs(roundOff).toFixed(2)}`}</span>
                          </div>
                        )}
                      </>
                    )}
                    <div style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: '1.05rem',
                      fontWeight: 900,
                      borderTop: '1.5px solid #000000',
                      paddingTop: '4px',
                      marginTop: '2px',
                      color: '#000000'
                    }}>
                      <span>Invoice Total:</span>
                      <span>₹{totalAmt.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                    </div>
                  </div>
                </div>

                {/* Statutory HSN/SAC Tax Summary Table (Mandatory GST Section) */}
                <div style={{ border: '1.5px solid #000000', borderTop: 'none', padding: '0.4rem 0.6rem', background: '#fafafa' }}>
                  <div style={{ fontSize: '0.68rem', fontWeight: 800, textTransform: 'uppercase', color: '#475569', marginBottom: 3 }}>
                    Tax Summary (HSN / SAC Breakdown):
                  </div>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '9px', textAlign: 'center' }}>
                    <thead>
                      <tr style={{ background: '#f1f5f9', borderBottom: '1px solid #000' }}>
                        <th style={{ border: '1px solid #cbd5e1', padding: '3px' }}>HSN/SAC</th>
                        <th style={{ border: '1px solid #cbd5e1', padding: '3px' }}>Taxable Value (₹)</th>
                        {isIntraState ? (
                          <>
                            <th style={{ border: '1px solid #cbd5e1', padding: '3px' }}>Central Tax Rate</th>
                            <th style={{ border: '1px solid #cbd5e1', padding: '3px' }}>Central Tax Amt (₹)</th>
                            <th style={{ border: '1px solid #cbd5e1', padding: '3px' }}>State Tax Rate</th>
                            <th style={{ border: '1px solid #cbd5e1', padding: '3px' }}>State Tax Amt (₹)</th>
                          </>
                        ) : (
                          <>
                            <th style={{ border: '1px solid #cbd5e1', padding: '3px' }}>Integrated Tax Rate</th>
                            <th style={{ border: '1px solid #cbd5e1', padding: '3px' }}>Integrated Tax Amt (₹)</th>
                          </>
                        )}
                        <th style={{ border: '1px solid #cbd5e1', padding: '3px' }}>Total Tax Amt (₹)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {hsnSummary.map((h, idx) => (
                        <tr key={idx}>
                          <td style={{ border: '1px solid #cbd5e1', padding: '3px', fontFamily: 'monospace', fontWeight: 700 }}>{h.hsn}</td>
                          <td style={{ border: '1px solid #cbd5e1', padding: '3px', textAlign: 'right', fontFamily: 'monospace' }}>{h.taxableValue.toFixed(2)}</td>
                          {isIntraState ? (
                            <>
                              <td style={{ border: '1px solid #cbd5e1', padding: '3px' }}>{(h.taxRate / 2)}%</td>
                              <td style={{ border: '1px solid #cbd5e1', padding: '3px', textAlign: 'right', fontFamily: 'monospace' }}>{h.cgstAmt.toFixed(2)}</td>
                              <td style={{ border: '1px solid #cbd5e1', padding: '3px' }}>{(h.taxRate / 2)}%</td>
                              <td style={{ border: '1px solid #cbd5e1', padding: '3px', textAlign: 'right', fontFamily: 'monospace' }}>{h.sgstAmt.toFixed(2)}</td>
                            </>
                          ) : (
                            <>
                              <td style={{ border: '1px solid #cbd5e1', padding: '3px' }}>{h.taxRate}%</td>
                              <td style={{ border: '1px solid #cbd5e1', padding: '3px', textAlign: 'right', fontFamily: 'monospace' }}>{h.igstAmt.toFixed(2)}</td>
                            </>
                          )}
                          <td style={{ border: '1px solid #cbd5e1', padding: '3px', textAlign: 'right', fontWeight: 700, fontFamily: 'monospace' }}>{h.totalTax.toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Bank Details, UPI QR Code, & Signatory Box */}
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: '1.4fr 0.9fr 1.1fr',
                  border: '1.5px solid #000000',
                  borderTop: 'none',
                  minHeight: 110
                }}>
                  {/* Left: Bank Account Details & Terms */}
                  <div style={{ padding: '0.6rem 0.8rem', borderRight: '1.5px solid #000000', fontSize: '9.5px' }}>
                    <div style={{ fontWeight: 800, textTransform: 'uppercase', marginBottom: 2 }}>Company Bank Details:</div>
                    <div>Bank Name: <strong>{bankSettings.bankName}</strong></div>
                    <div>A/c No: <strong>{bankSettings.accountNo}</strong></div>
                    <div>IFSC: <strong>{bankSettings.ifscCode}</strong> &bull; Branch: {bankSettings.branch}</div>
                    
                    <div style={{ marginTop: 6, fontSize: '8.5px', color: '#475569' }}>
                      <strong style={{ color: '#000' }}>Terms &amp; Conditions:</strong>
                      <div style={{ whiteSpace: 'pre-line', marginTop: 1 }}>{bankSettings.terms}</div>
                    </div>
                  </div>

                  {/* Center: Dynamic Scan to Pay UPI QR Code */}
                  <div style={{
                    padding: '0.5rem',
                    borderRight: '1.5px solid #000000',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    textAlign: 'center'
                  }}>
                    <div style={{ fontSize: '9px', fontWeight: 800, textTransform: 'uppercase', marginBottom: 3 }}>
                      Scan to Pay via UPI
                    </div>
                    <div style={{ background: '#fff', padding: '4px', border: '1px solid #000' }}>
                      <QRCode value={upiPayString} size={76} />
                    </div>
                    <div style={{ fontSize: '8.5px', fontWeight: 700, marginTop: 3 }}>
                      UPI: {bankSettings.upiId}
                    </div>
                  </div>

                  {/* Right: Authorized Signatory */}
                  <div style={{
                    padding: '0.6rem 0.8rem',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    textAlign: 'right'
                  }}>
                    <div style={{ fontSize: '9.5px', fontWeight: 700 }}>
                      For <strong>{compName}</strong>
                    </div>
                    <div style={{ fontSize: '9px', color: '#64748b', fontStyle: 'italic', marginBottom: '2.5rem' }}>
                      [Authorized Signatory]
                    </div>
                    <div style={{ fontSize: '8px', color: '#64748b' }}>
                      This is a computer generated invoice.
                    </div>
                  </div>
                </div>

              </div>
            )}

            {/* ═════════════════════════════════════════════════════════════════════ */}
            {/* MODE 2: 3-INCH (80mm) POS THERMAL COUNTER SLIP                      */}
            {/* ═════════════════════════════════════════════════════════════════════ */}
            {printFormat === 'THERMAL_80MM' && (
              <div style={{
                background: '#ffffff',
                color: '#000000',
                width: 320,
                padding: '1rem',
                borderRadius: '4px',
                border: '1px dashed #94a3b8',
                fontFamily: "'Courier New', Courier, monospace",
                fontSize: '11px',
                lineHeight: 1.3
              }}>
                <div style={{ textAlign: 'center', marginBottom: '0.6rem' }}>
                  <div style={{ fontWeight: 900, fontSize: '14px', textTransform: 'uppercase' }}>{compName}</div>
                  <div style={{ fontSize: '10px' }}>{compAddress}</div>
                  <div style={{ fontSize: '10px' }}>GSTIN: {compGst}</div>
                  <div style={{ fontSize: '10px' }}>Tel: {compPhone}</div>
                  <div style={{ margin: '4px 0', borderBottom: '1px dashed #000' }}></div>
                  <div style={{ fontWeight: 800, fontSize: '12px' }}>RETAIL TAX INVOICE</div>
                  <div style={{ margin: '4px 0', borderBottom: '1px dashed #000' }}></div>
                </div>

                <div style={{ fontSize: '10.5px', marginBottom: '0.5rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>Bill No: <strong>#{vchNo}</strong></span>
                    <span>Date: {billDate}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>Cust: <strong>{partyName}</strong></span>
                    <span>Time: {billTime}</span>
                  </div>
                  {customerMobile && <div>Ph: {customerMobile}</div>}
                  {partyGst && <div>Buyer GST: {partyGst}</div>}
                </div>

                <div style={{ borderBottom: '1px dashed #000', margin: '4px 0' }}></div>

                {/* Items */}
                <table style={{ width: '100%', fontSize: '10.5px', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ textAlign: 'left', borderBottom: '1px solid #000' }}>
                      <th style={{ width: '50%' }}>Item</th>
                      <th style={{ textAlign: 'center', width: '15%' }}>Qty</th>
                      <th style={{ textAlign: 'right', width: '15%' }}>Rate</th>
                      <th style={{ textAlign: 'right', width: '20%' }}>Amt</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((it, idx) => (
                      <tr key={idx}>
                        <td style={{ padding: '2px 0' }}>
                          {it.name}
                          {it.batchNo && <div style={{ fontSize: '9px' }}>B:{it.batchNo}</div>}
                        </td>
                        <td style={{ textAlign: 'center', padding: '2px 0' }}>{it.qty}</td>
                        <td style={{ textAlign: 'right', padding: '2px 0' }}>{it.price.toFixed(1)}</td>
                        <td style={{ textAlign: 'right', padding: '2px 0', fontWeight: 700 }}>{it.lineTotal.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div style={{ borderBottom: '1px dashed #000', margin: '6px 0' }}></div>

                {/* Totals */}
                <div style={{ fontSize: '11px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>Total Qty / Items:</span>
                    <strong>{totalQty} / {items.length}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>Taxable Subtotal:</span>
                    <span>₹{taxableTotal.toFixed(2)}</span>
                  </div>
                  {isIntraState ? (
                    <>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>CGST:</span>
                        <span>₹{(totalTaxAmt / 2).toFixed(2)}</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>SGST:</span>
                        <span>₹{(totalTaxAmt / 2).toFixed(2)}</span>
                      </div>
                    </>
                  ) : (
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>IGST:</span>
                      <span>₹{totalTaxAmt.toFixed(2)}</span>
                    </div>
                  )}
                  {discountAmt > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>Discount:</span>
                      <span>-₹{discountAmt.toFixed(2)}</span>
                    </div>
                  )}
                  {roundOff !== 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>Round-Off:</span>
                      <span>{roundOff > 0 ? `+${roundOff.toFixed(2)}` : roundOff.toFixed(2)}</span>
                    </div>
                  )}
                  
                  <div style={{ borderBottom: '1px solid #000', margin: '4px 0' }}></div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '14px', fontWeight: 900 }}>
                    <span>NET PAYABLE:</span>
                    <span>₹{totalAmt.toFixed(2)}</span>
                  </div>

                  <div style={{ borderBottom: '1px solid #000', margin: '4px 0' }}></div>
                  <div style={{ fontSize: '9.5px', fontStyle: 'italic' }}>
                    {amountInWords}
                  </div>
                </div>

                {/* Payment Breakdown */}
                <div style={{ marginTop: '0.4rem', fontSize: '10px' }}>
                  <div>Pay Mode: <strong>{billData.paymentMode || 'CASH'}</strong></div>
                  {billData.changeDue > 0 && (
                    <div>Change Returned: ₹{billData.changeDue.toFixed(2)}</div>
                  )}
                </div>

                {/* Compact QR Code for Scan to Pay */}
                <div style={{ textAlign: 'center', marginTop: '0.6rem', borderTop: '1px dashed #000', paddingTop: '0.5rem' }}>
                  <div style={{ fontSize: '9.5px', fontWeight: 800, marginBottom: 3 }}>SCAN &amp; PAY VIA UPI</div>
                  <div style={{ display: 'inline-block', background: '#fff', padding: 2 }}>
                    <QRCode value={upiPayString} size={85} />
                  </div>
                  <div style={{ fontSize: '9px', marginTop: 2 }}>UPI: {bankSettings.upiId}</div>
                </div>

                <div style={{ textAlign: 'center', marginTop: '0.6rem', borderTop: '1px dashed #000', paddingTop: '0.4rem', fontSize: '9.5px' }}>
                  *** THANK YOU! VISIT AGAIN ***<br />
                  Powered by BusySync Web &bull; Busy 21 ERP
                </div>
              </div>
            )}

            {/* ═════════════════════════════════════════════════════════════════════ */}
            {/* MODE 3: 2-INCH (58mm) HANDHELD / BLUETOOTH THERMAL SLIP            */}
            {/* ═════════════════════════════════════════════════════════════════════ */}
            {printFormat === 'THERMAL_58MM' && (
              <div style={{
                background: '#ffffff',
                color: '#000000',
                width: 240,
                padding: '0.6rem',
                borderRadius: '4px',
                border: '1px dashed #94a3b8',
                fontFamily: "'Courier New', Courier, monospace",
                fontSize: '9.5px',
                lineHeight: 1.25
              }}>
                <div style={{ textAlign: 'center', marginBottom: '0.4rem' }}>
                  <div style={{ fontWeight: 900, fontSize: '12px' }}>{compName}</div>
                  <div style={{ fontSize: '8.5px' }}>GST: {compGst}</div>
                  <div style={{ fontSize: '8.5px' }}>Ph: {compPhone}</div>
                  <div style={{ borderBottom: '1px dashed #000', margin: '3px 0' }}></div>
                  <div style={{ fontWeight: 800 }}>CASH MEMO / BILL</div>
                  <div style={{ borderBottom: '1px dashed #000', margin: '3px 0' }}></div>
                </div>

                <div style={{ fontSize: '9px', marginBottom: '0.3rem' }}>
                  <div>No: <strong>#{vchNo}</strong> | {billDate}</div>
                  <div>Cust: {partyName}</div>
                </div>

                <div style={{ borderBottom: '1px dashed #000', margin: '3px 0' }}></div>

                {/* Items */}
                <table style={{ width: '100%', fontSize: '9px', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid #000', textAlign: 'left' }}>
                      <th>Item</th>
                      <th style={{ textAlign: 'center' }}>Q</th>
                      <th style={{ textAlign: 'right' }}>Amt</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((it, idx) => (
                      <tr key={idx}>
                        <td style={{ padding: '1px 0' }}>{it.name}</td>
                        <td style={{ textAlign: 'center', padding: '1px 0' }}>{it.qty}</td>
                        <td style={{ textAlign: 'right', padding: '1px 0', fontWeight: 700 }}>{it.lineTotal.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div style={{ borderBottom: '1px dashed #000', margin: '4px 0' }}></div>

                <div style={{ fontSize: '9.5px', display: 'flex', flexDirection: 'column', gap: '1px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>Subtotal:</span>
                    <span>₹{taxableTotal.toFixed(2)}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>GST:</span>
                    <span>₹{totalTaxAmt.toFixed(2)}</span>
                  </div>
                  <div style={{ borderBottom: '1px solid #000', margin: '2px 0' }}></div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: 900 }}>
                    <span>NET:</span>
                    <span>₹{totalAmt.toFixed(2)}</span>
                  </div>
                  <div style={{ borderBottom: '1px solid #000', margin: '2px 0' }}></div>
                </div>

                <div style={{ textAlign: 'center', marginTop: '0.4rem' }}>
                  <div style={{ fontSize: '8.5px', fontWeight: 800 }}>SCAN TO PAY</div>
                  <div style={{ display: 'inline-block', background: '#fff', padding: 2 }}>
                    <QRCode value={upiPayString} size={65} />
                  </div>
                  <div style={{ fontSize: '8px' }}>{bankSettings.upiId}</div>
                </div>

                <div style={{ textAlign: 'center', marginTop: '0.4rem', borderTop: '1px dashed #000', paddingTop: '3px', fontSize: '8.5px' }}>
                  THANK YOU! VISIT AGAIN
                </div>
              </div>
            )}

          </div>
        </div>

        {/* Modal Bottom Action Bar */}
        <div style={{
          padding: '0.75rem 1.25rem',
          borderTop: '1px solid var(--border-subtle, #334155)',
          background: 'var(--bg-secondary, #0f172a)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.65rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={handlePrint}
              className="btn btn-primary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontWeight: 800 }}
            >
              <Printer size={14} />
              <span>Print {printFormat === 'A4' ? 'A4 Invoice' : `${printFormat === 'THERMAL_80MM' ? '3"' : '2"'} Slip`}</span>
            </button>

            <button
              type="button"
              onClick={handleSendWhatsApp}
              className="btn btn-secondary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', color: '#22c55e' }}
            >
              <Send size={13} />
              <span>Share on WhatsApp</span>
            </button>

            <button
              type="button"
              onClick={handleCopyText}
              className="btn btn-secondary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
            >
              {copied ? <Check size={13} color="#10b981" /> : <Copy size={13} />}
              <span>{copied ? 'Copied' : 'Copy Text'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="btn btn-secondary btn-sm"
          >
            Close
          </button>
        </div>

      </div>
    </div>
  );
}
