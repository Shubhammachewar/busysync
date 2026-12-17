import * as XLSX from 'xlsx';
import { getDocumentBrandingSync } from './jsPdfBranding';

/**
 * Export Utilities for Analytics Dashboards (Excel .xlsx)
 */
export function exportToExcel(filename, data, sheetName = 'Report') {
  if (!data || !data.length) return;

  const cleanRows = data.map(item => {
    const row = {};
    for (const [k, v] of Object.entries(item)) {
      if (v === null || v === undefined) row[k] = '';
      else if (typeof v !== 'object' || v instanceof Date) row[k] = v;
    }
    return row;
  });

  const ws = XLSX.utils.json_to_sheet(cleanRows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, String(sheetName || 'Report').slice(0, 31));
  const outName = filename.replace(/\.csv$/i, '') + (filename.toLowerCase().endsWith('.xlsx') ? '' : '.xlsx');
  XLSX.writeFile(wb, outName);
}

// Backward-compatible alias: outputs .xlsx instead of .csv
export function exportToCsv(filename, data) {
  return exportToExcel(filename, data, 'Report');
}

export function exportTableToPdf(title, columns, rows, subtitle = '') {
  if (typeof window === 'undefined') return;
  const escapeHtml = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const branding = getDocumentBrandingSync('analytics_report');
  const accent = branding.accentHex || '#2878F0';
  const headerHtml = columns.map(c => `<th style="text-align:left;padding:8px 10px;border-bottom:2px solid #142B4A;font-size:11px;text-transform:uppercase;color:#142B4A;">${escapeHtml(c)}</th>`).join('');
  const bodyHtml = (rows || []).map((r, idx) => {
    const cells = Array.isArray(r) ? r : columns.map(c => r[c]);
    return `<tr style="background:${idx % 2 === 0 ? '#ffffff' : '#f8fafc'};">${cells.map(cell => `<td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;font-size:12px;color:#0f172a;">${escapeHtml(cell)}</td>`).join('')}</tr>`;
  }).join('');

  const topBannerHtml = branding.headerMode === 'hidden'
    ? `<div style="padding-bottom:6px;margin-bottom:8px;border-bottom:1px solid #cbd5e1;font-size:16px;font-weight:800;color:#0f172a;">${escapeHtml(branding.docTitle || title)} ${subtitle ? `<span style="font-size:11px;font-weight:500;color:#475569;">(${escapeHtml(subtitle)})</span>` : ''}</div>`
    : `<div style="display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid ${escapeHtml(accent)};padding-bottom:8px;">
      <div>
        <div style="font-size:18px;font-weight:800;color:#0f172a;">${escapeHtml(branding.shopName)} &mdash; <span style="color:${escapeHtml(accent)};">${escapeHtml(branding.docTitle || title)}</span></div>
        ${(branding.gstin || branding.phone || branding.address) ? `<div style="font-size:10px;color:#475569;margin-top:2px;">${[branding.gstin ? `GSTIN: ${branding.gstin}` : '', branding.phone ? `Mob: ${branding.phone}` : '', branding.address].filter(Boolean).map(escapeHtml).join(' | ')}</div>` : ''}
        ${subtitle ? `<div style="font-size:11px;color:#475569;margin-top:2px;">${escapeHtml(subtitle)}</div>` : ''}
      </div>
      <div style="font-size:11px;color:#64748b;">Generated ${new Date().toLocaleString('en-IN')}</div>
    </div>`;

  const termsHtml = branding.customTerms ? `<div style="margin-top:14px;padding:7px 10px;background:#f8fafc;border:1px dashed #cbd5e1;border-radius:4px;font-size:10px;color:#475569;"><strong>Terms:</strong> ${escapeHtml(branding.customTerms)}</div>` : '';
  const signHtml = branding.showSignatory ? `<div style="margin-top:18px;text-align:right;font-size:11px;color:#334155;"><strong>For ${escapeHtml(branding.shopName)}</strong><br/><span style="font-size:10px;color:#64748b;">(${escapeHtml(branding.signatoryTitle)})</span></div>` : '';
  const footerHtml = branding.showFooter !== false ? `<div style="margin-top:14px;padding-top:6px;border-top:1px dashed #cbd5e1;text-align:center;font-size:9px;color:#64748b;">${escapeHtml(branding.universalFooterText)}</div>` : '';

  const html = `<!doctype html><html><head><title>${escapeHtml(branding.docTitle || title)}</title><style>
    @page { size: A4; margin: 14mm; }
    body { font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #142B4A; margin: 0; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; }
  </style></head><body>
    ${topBannerHtml}
    <table><thead><tr>${headerHtml}</tr></thead><tbody>${bodyHtml}</tbody></table>
    ${termsHtml}${signHtml}${footerHtml}
  </body></html>`;

  const win = window.open('', '_blank', 'width=960,height=720');
  if (!win) return;
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
  setTimeout(() => { win.print(); }, 250);
}

export async function exportToPdf(element, phone, message) {
  if (phone) {
    const res = await fetch('/api/crm/smart-messages/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mobileNo: phone,
        message: message || 'Party Analytics Report'
      })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to dispatch via WhatsApp');
    }
  }
}
