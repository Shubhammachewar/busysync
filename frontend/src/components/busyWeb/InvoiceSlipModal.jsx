import React, { useRef } from 'react';
import { 
  X, Printer, Send, CheckCircle2, Building2, 
  Phone, MapPin, Calendar, FileText, Check, Download
} from 'lucide-react';
import toast from 'react-hot-toast';

export default function InvoiceSlipModal({
  isOpen,
  onClose,
  billData,
  selectedCompany
}) {
  const printRef = useRef(null);

  if (!isOpen || !billData) return null;

  const compName = selectedCompany?.name || 'BusySync Enterprise';
  const compGst = selectedCompany?.gstNo || '';
  const compAddress = selectedCompany?.address || '';
  const compPhone = selectedCompany?.phone || selectedCompany?.mobile || '';

  const items = billData.items || [];
  const totalAmt = parseFloat(billData.totalAmt) || 0;
  const vchNo = billData.vchNo || 'DRAFT';
  const billDate = billData.date ? new Date(billData.date).toLocaleDateString('en-IN') : new Date().toLocaleDateString('en-IN');
  const partyName = billData.partyName || 'Cash Sale';
  const customerMobile = billData.mobileNo || '';

  const handlePrint = () => {
    if (!printRef.current) {
      window.print();
      return;
    }
    const printWindow = window.open('', '_blank', 'width=850,height=900');
    if (!printWindow) {
      window.print();
      return;
    }
    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Tax Invoice #${vchNo}</title>
          <style>
            body { font-family: system-ui, -apple-system, sans-serif; margin: 20px; color: #000; background: #fff; }
            table { width: 100%; border-collapse: collapse; }
            th, td { padding: 6px 8px; font-size: 12px; }
            @page { margin: 10mm; }
          </style>
        </head>
        <body>
          ${printRef.current.innerHTML}
          <script>
            window.onload = function() { window.print(); window.close(); }
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  const handleSendWhatsApp = () => {
    const cleanMob = (customerMobile || '').replace(/\D/g, '');
    if (!cleanMob || cleanMob.length < 10) {
      toast.error('No valid 10-digit customer phone number found');
      return;
    }

    const formattedNumber = cleanMob.length === 10 ? `91${cleanMob}` : cleanMob;
    
    // Construct item summary
    let itemsText = items.map((it, idx) => {
      const bText = it.batchNo || it.batchNumber;
      const bInfo = bText ? ` (B: ${bText}${it.expiryDate ? `, Exp: ${new Date(it.expiryDate).toLocaleDateString('en-IN')}` : ''})` : '';
      return `${idx + 1}. ${it.name}${bInfo} - ${it.qty} ${it.unit || ''} x ₹${it.price} = ₹${it.amount}`;
    }).join('\n');

    const msg = `*TAX INVOICE / BILL*\n${compName}\nInvoice No: *#${vchNo}*\nDate: ${billDate}\nCustomer: *${partyName}*\n\n*Items:*\n${itemsText}\n\n*Total Amount: ₹${totalAmt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}*\n\nThank you for your business!`;
    const url = `https://wa.me/${formattedNumber}?text=${encodeURIComponent(msg)}`;
    window.open(url, '_blank');
  };

  return (
    <div 
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10000,
        background: 'rgba(0, 0, 0, 0.8)',
        backdropFilter: 'blur(5px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1.25rem'
      }}
      onClick={onClose}
    >
      <div 
        className="content-card"
        style={{
          width: '100%',
          maxWidth: 680,
          maxHeight: '92vh',
          background: 'var(--bg-elevated, #1e293b)',
          border: '1px solid var(--border-subtle, #334155)',
          borderRadius: 'var(--radius-lg, 12px)',
          overflow: 'hidden',
          boxShadow: '0 25px 60px -15px rgba(0, 0, 0, 0.7)',
          display: 'flex',
          flexDirection: 'column'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Top Bar */}
        <div style={{
          padding: '0.85rem 1.25rem',
          borderBottom: '1px solid var(--border-subtle, #334155)',
          background: 'var(--bg-secondary, #0f172a)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <CheckCircle2 size={20} color="#10b981" />
            <div>
              <h4 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                Tax Invoice #{vchNo} Generated
              </h4>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                Saved in Busy BDS database &bull; Ready to Print or WhatsApp
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="btn btn-ghost btn-sm"
            style={{ padding: '0.35rem', color: 'var(--text-tertiary)' }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Printable Invoice Container */}
        <div style={{ overflowY: 'auto', padding: '1.25rem', flex: 1 }}>
          <div 
            ref={printRef}
            style={{
              background: '#ffffff',
              color: '#0f172a',
              padding: '1.5rem',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              fontFamily: 'system-ui, -apple-system, sans-serif'
            }}
          >
            {/* Invoice Header */}
            <div style={{ textAlign: 'center', borderBottom: '2px solid #0f172a', paddingBottom: '0.85rem', marginBottom: '1rem' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#64748b' }}>
                Tax Invoice / Cash Memo
              </div>
              <h2 style={{ margin: '0.2rem 0', fontSize: '1.35rem', fontWeight: 900, color: '#0f172a' }}>
                {compName}
              </h2>
              {compAddress && <div style={{ fontSize: '0.8rem', color: '#475569' }}>{compAddress}</div>}
              <div style={{ fontSize: '0.78rem', color: '#475569', marginTop: '0.2rem', display: 'flex', justifyContent: 'center', gap: '1rem' }}>
                {compPhone && <span>Tel: {compPhone}</span>}
                {compGst && <span>GSTIN: <strong>{compGst}</strong></span>}
              </div>
            </div>

            {/* Bill Details Banner */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '6px',
              padding: '0.75rem 1rem',
              marginBottom: '1rem',
              fontSize: '0.82rem'
            }}>
              <div>
                <div style={{ color: '#64748b', fontSize: '0.72rem', textTransform: 'uppercase', fontWeight: 700 }}>Billed To:</div>
                <div style={{ fontWeight: 800, fontSize: '0.95rem', color: '#0f172a' }}>{partyName}</div>
                {customerMobile && <div style={{ color: '#475569' }}>Ph: {customerMobile}</div>}
                {billData.address && <div style={{ color: '#64748b', fontSize: '0.75rem' }}>{billData.address}</div>}
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ color: '#64748b', fontSize: '0.72rem', textTransform: 'uppercase', fontWeight: 700 }}>Invoice Details:</div>
                <div style={{ fontWeight: 800, fontSize: '0.95rem', color: '#4f46e5' }}>#{vchNo}</div>
                <div style={{ color: '#475569' }}>Date: {billDate}</div>
                <div style={{ color: '#059669', fontWeight: 700 }}>Direct BDS Sync: Active</div>
                {billData.paymentMode && (
                  <div style={{ color: '#0284c7', fontWeight: 600, fontSize: '0.74rem' }}>
                    Pay: {billData.paymentMode} {billData.paymentMode === 'SPLIT' ? `(Cash ₹${billData.cashAmt || 0} + UPI ₹${billData.bankAmt || 0})` : ''}
                  </div>
                )}
              </div>
            </div>

            {/* Items Table */}
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem', marginBottom: '1rem' }}>
              <thead>
                <tr style={{ background: '#f1f5f9', borderBottom: '1.5px solid #cbd5e1' }}>
                  <th style={{ padding: '0.5rem 0.6rem', textAlign: 'left', width: 30 }}>#</th>
                  <th style={{ padding: '0.5rem 0.6rem', textAlign: 'left' }}>Item Description</th>
                  <th style={{ padding: '0.5rem 0.6rem', textAlign: 'left', width: 85 }}>Batch #</th>
                  <th style={{ padding: '0.5rem 0.6rem', textAlign: 'left', width: 80 }}>Exp Date</th>
                  <th style={{ padding: '0.5rem 0.6rem', textAlign: 'right', width: 65 }}>Qty</th>
                  <th style={{ padding: '0.5rem 0.6rem', textAlign: 'right', width: 80 }}>Rate (₹)</th>
                  <th style={{ padding: '0.5rem 0.6rem', textAlign: 'right', width: 95 }}>Amount (₹)</th>
                </tr>
              </thead>
              <tbody>
                {items.map((it, idx) => (
                  <tr key={idx} style={{ borderBottom: '1px solid #e2e8f0' }}>
                    <td style={{ padding: '0.5rem 0.6rem', color: '#64748b' }}>{idx + 1}</td>
                    <td style={{ padding: '0.5rem 0.6rem', fontWeight: 600, color: '#0f172a' }}>
                      {it.name || it.itemCode}
                      {it.hsnCode && <span style={{ marginLeft: 6, fontSize: '0.7rem', color: '#64748b' }}>(HSN: {it.hsnCode})</span>}
                    </td>
                    <td style={{ padding: '0.5rem 0.6rem', fontFamily: 'monospace', color: '#475569' }}>
                      {it.batchNo || it.batchNumber || '—'}
                    </td>
                    <td style={{ padding: '0.5rem 0.6rem', color: '#475569', fontSize: '0.74rem' }}>
                      {it.expiryDate ? new Date(it.expiryDate).toLocaleDateString('en-IN') : '—'}
                    </td>
                    <td style={{ padding: '0.5rem 0.6rem', textAlign: 'right', fontFamily: 'monospace', fontWeight: 600 }}>
                      {it.qty} {it.unit || ''}
                    </td>
                    <td style={{ padding: '0.5rem 0.6rem', textAlign: 'right', fontFamily: 'monospace' }}>
                      ₹{parseFloat(it.price).toFixed(2)}
                    </td>
                    <td style={{ padding: '0.5rem 0.6rem', textAlign: 'right', fontFamily: 'monospace', fontWeight: 700, color: '#0f172a' }}>
                      ₹{parseFloat(it.amount).toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Grand Total */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', borderTop: '2px solid #0f172a', paddingTop: '0.75rem' }}>
              <div style={{ width: 240, display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                {billData.discountAmt > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: '#dc2626' }}>
                    <span>Discount:</span>
                    <span>-₹{parseFloat(billData.discountAmt).toFixed(2)}</span>
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '1.05rem', fontWeight: 900, color: '#0f172a' }}>
                  <span>Grand Total:</span>
                  <span>₹{totalAmt.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                </div>
              </div>
            </div>

            {/* Footer Notice */}
            <div style={{ marginTop: '1.25rem', paddingTop: '0.75rem', borderTop: '1px dashed #cbd5e1', display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', color: '#64748b' }}>
              <span>Generated via BusySync Web Engine &bull; Valid Computer Generated Invoice</span>
              <span>Authorized Signatory</span>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div style={{
          padding: '0.85rem 1.25rem',
          borderTop: '1px solid var(--border-subtle, #334155)',
          background: 'var(--bg-secondary, #0f172a)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.65rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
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
              onClick={handlePrint}
              className="btn btn-primary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
            >
              <Printer size={13} />
              <span>Print Tax Invoice</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="btn btn-secondary btn-sm"
          >
            Done
          </button>
        </div>

      </div>
    </div>
  );
}
