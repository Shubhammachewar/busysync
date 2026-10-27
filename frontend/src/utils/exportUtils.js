/**
 * Export Utilities for Analytics Dashboards
 */

export function exportToCsv(filename, data) {
  if (!data || !data.length) return;

  const sample = data[0];
  const keys = Object.keys(sample).filter(k => typeof sample[k] !== 'object' && !Array.isArray(sample[k]));

  const headers = keys.join(',');
  const rows = data.map(item => {
    return keys.map(k => {
      let val = item[k];
      if (val === null || val === undefined) val = '';
      const str = String(val).replace(/"/g, '""');
      return str.includes(',') || str.includes('"') || str.includes('\n') ? `"${str}"` : str;
    }).join(',');
  });

  const csvContent = '\uFEFF' + [headers, ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);
}

export async function exportToPdf(element, phone, message) {
  // If sharing via backend WhatsApp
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
