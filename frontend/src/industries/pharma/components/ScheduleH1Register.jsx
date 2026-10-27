import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { 
  FileText, Search, Plus, Trash2, Send, 
  Printer, ShieldCheck, Download, CheckCircle2 
} from 'lucide-react';

export default function ScheduleH1RegisterComponent() {
  const [entries, setEntries] = useState([
    {
      id: 'SCH-001',
      date: '10-Oct-2026',
      patientName: 'Kailash Meshram',
      patientAddress: 'At Po Soundad, Gondia',
      doctorName: 'Dr. A. K. Agrawal (MBBS, MD)',
      doctorRegNo: 'MCI-2012-98441',
      drugName: 'Alprax 0.5mg (Alprazolam)',
      batchNo: 'ALP26-90',
      qtyDispensed: 10,
      dispensedBy: 'Regd. Pharmacist (MSPC-94022)'
    },
    {
      id: 'SCH-002',
      date: '11-Oct-2026',
      patientName: 'Devendra Rahangdale',
      patientAddress: 'Sadak Arjuni, Gondia',
      doctorName: 'Dr. P. S. Bhalerao (MBBS)',
      doctorRegNo: 'MMC-2015-11029',
      drugName: 'Zolcalm 5mg (Zolpidem Tartrate)',
      batchNo: 'ZOL-4412',
      qtyDispensed: 15,
      dispensedBy: 'Regd. Pharmacist (MSPC-94022)'
    }
  ]);

  const [form, setForm] = useState({
    patientName: '',
    patientAddress: '',
    doctorName: '',
    doctorRegNo: '',
    drugName: '',
    batchNo: '',
    qtyDispensed: ''
  });

  const handleAddEntry = () => {
    if (!form.patientName || !form.doctorName || !form.drugName || !form.qtyDispensed) {
      toast.error('Please enter patient name, prescribing doctor, drug name, and quantity.');
      return;
    }
    const newEntry = {
      id: `SCH-00${entries.length + 1}`,
      date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
      ...form,
      qtyDispensed: parseInt(form.qtyDispensed) || 1,
      dispensedBy: 'Regd. Pharmacist (MSPC-94022)'
    };
    setEntries([newEntry, ...entries]);
    setForm({ patientName: '', patientAddress: '', doctorName: '', doctorRegNo: '', drugName: '', batchNo: '', qtyDispensed: '' });
    toast.success(`Schedule H1 Dispensation ${newEntry.id} recorded in statutory audit register!`);
  };

  const handleExportCSV = () => {
    const headers = ['Entry ID', 'Date', 'Patient Name', 'Patient Address', 'Doctor Name', 'Doctor Reg No', 'Drug Name', 'Batch No', 'Qty Dispensed', 'Pharmacist'];
    const rows = entries.map(e => [
      e.id, e.date, `"${e.patientName}"`, `"${e.patientAddress}"`, `"${e.doctorName}"`, e.doctorRegNo, `"${e.drugName}"`, e.batchNo, e.qtyDispensed, `"${e.dispensedBy}"`
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Schedule_H1_Register_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Official Schedule H1 CSV register exported!');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Banner */}
      <div style={{
        padding: '1.25rem 1.5rem',
        borderRadius: '1rem',
        background: 'linear-gradient(135deg, rgba(6, 182, 212, 0.12) 0%, rgba(8, 145, 178, 0.05) 100%)',
        border: '1.5px solid rgba(6, 182, 212, 0.35)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '1rem'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
          <div style={{ width: 44, height: 44, borderRadius: '0.75rem', background: 'rgba(6, 182, 212, 0.22)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <FileText size={24} color="#06b6d4" />
          </div>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              Statutory Schedule H &amp; H1 Narcotics Register
            </h3>
            <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>
              Mandatory Drugs &amp; Cosmetics Rules 1945 audit book. Preserves prescribing doctor, patient address, and batch logs for 3 years.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          <button
            type="button"
            onClick={handleExportCSV}
            className="btn btn-secondary btn-sm"
            style={{ padding: '0.55rem 0.95rem', fontSize: '0.8rem', fontWeight: 700, color: '#06b6d4', display: 'flex', alignItems: 'center', gap: '0.35rem' }}
          >
            <Download size={13} /> Export Audit CSV
          </button>
        </div>
      </div>

      {/* New Entry Form */}
      <div style={{
        background: 'var(--bg-elevated)',
        border: '1px solid var(--border-subtle)',
        borderRadius: '1rem',
        padding: '1.25rem 1.5rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.85rem'
      }}>
        <span style={{ fontSize: '0.86rem', fontWeight: 800, color: 'var(--text-primary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
          + Record Schedule H1 Dispensation Entry
        </span>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.75rem' }}>
          <input
            type="text"
            placeholder="Patient Name *"
            value={form.patientName}
            onChange={(e) => setForm({ ...form, patientName: e.target.value })}
            style={{ padding: '0.55rem 0.75rem', borderRadius: '0.5rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.84rem' }}
          />
          <input
            type="text"
            placeholder="Patient Address"
            value={form.patientAddress}
            onChange={(e) => setForm({ ...form, patientAddress: e.target.value })}
            style={{ padding: '0.55rem 0.75rem', borderRadius: '0.5rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.84rem' }}
          />
          <input
            type="text"
            placeholder="Prescribing Doctor *"
            value={form.doctorName}
            onChange={(e) => setForm({ ...form, doctorName: e.target.value })}
            style={{ padding: '0.55rem 0.75rem', borderRadius: '0.5rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.84rem' }}
          />
          <input
            type="text"
            placeholder="Doctor MCI/MMC Reg No"
            value={form.doctorRegNo}
            onChange={(e) => setForm({ ...form, doctorRegNo: e.target.value })}
            style={{ padding: '0.55rem 0.75rem', borderRadius: '0.5rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.84rem' }}
          />
          <input
            type="text"
            placeholder="Drug Name *"
            value={form.drugName}
            onChange={(e) => setForm({ ...form, drugName: e.target.value })}
            style={{ padding: '0.55rem 0.75rem', borderRadius: '0.5rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.84rem' }}
          />
          <input
            type="text"
            placeholder="Batch No"
            value={form.batchNo}
            onChange={(e) => setForm({ ...form, batchNo: e.target.value })}
            style={{ padding: '0.55rem 0.75rem', borderRadius: '0.5rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.84rem', fontFamily: 'monospace' }}
          />
          <input
            type="number"
            placeholder="Qty Dispensed *"
            value={form.qtyDispensed}
            onChange={(e) => setForm({ ...form, qtyDispensed: e.target.value })}
            style={{ padding: '0.55rem 0.75rem', borderRadius: '0.5rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.84rem' }}
          />
          <button
            type="button"
            onClick={handleAddEntry}
            className="btn btn-primary"
            style={{ padding: '0.55rem 1rem', fontSize: '0.84rem', fontWeight: 800, background: '#06b6d4', border: 'none', color: '#fff' }}
          >
            Record in Register
          </button>
        </div>
      </div>

      {/* Register Table */}
      <div style={{
        background: 'var(--bg-elevated)',
        border: '1px solid var(--border-subtle)',
        borderRadius: '1rem',
        overflow: 'hidden'
      }}>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.84rem' }}>
            <thead>
              <tr style={{ background: 'var(--bg-primary)', borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-tertiary)', fontSize: '0.74rem', textTransform: 'uppercase' }}>
                <th style={{ padding: '0.75rem 1rem' }}>Entry ID</th>
                <th style={{ padding: '0.75rem 1rem' }}>Date</th>
                <th style={{ padding: '0.75rem 1rem' }}>Patient Details</th>
                <th style={{ padding: '0.75rem 1rem' }}>Prescribing Doctor</th>
                <th style={{ padding: '0.75rem 1rem' }}>Drug &amp; Batch</th>
                <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>Dispensed Qty</th>
                <th style={{ padding: '0.75rem 1rem' }}>Registered Pharmacist</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => (
                <tr key={e.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                  <td style={{ padding: '0.75rem 1rem', fontWeight: 800, color: '#06b6d4' }}>{e.id}</td>
                  <td style={{ padding: '0.75rem 1rem', fontWeight: 600 }}>{e.date}</td>
                  <td style={{ padding: '0.75rem 1rem' }}>
                    <strong style={{ color: 'var(--text-primary)', display: 'block' }}>{e.patientName}</strong>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>{e.patientAddress}</span>
                  </td>
                  <td style={{ padding: '0.75rem 1rem' }}>
                    <strong style={{ color: 'var(--text-primary)', display: 'block' }}>{e.doctorName}</strong>
                    <span style={{ fontSize: '0.72rem', color: '#06b6d4', fontFamily: 'monospace' }}>{e.doctorRegNo}</span>
                  </td>
                  <td style={{ padding: '0.75rem 1rem' }}>
                    <strong style={{ color: 'var(--text-primary)', display: 'block' }}>{e.drugName}</strong>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontFamily: 'monospace' }}>Batch: {e.batchNo}</span>
                  </td>
                  <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontWeight: 900, color: '#ef4444' }}>{e.qtyDispensed} Tabs</td>
                  <td style={{ padding: '0.75rem 1rem', color: 'var(--text-secondary)', fontSize: '0.78rem' }}>{e.dispensedBy}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
