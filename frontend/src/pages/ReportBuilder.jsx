import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { 
  Download, Database, Filter, Table as TableIcon, 
  Plus, CheckCircle2, List, LayoutGrid, AlertCircle, Play
} from 'lucide-react';
import '../styles/design-system.css';

const ReportBuilder = () => {
  const [models, setModels] = useState({});
  const [selectedModel, setSelectedModel] = useState('Voucher');
  const [availableFields, setAvailableFields] = useState([]);
  const [selectedFields, setSelectedFields] = useState([]);
  const [reportData, setReportData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [limit, setLimit] = useState(500);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    fetchModels();
  }, []);

  useEffect(() => {
    if (models[selectedModel]) {
      const allFields = models[selectedModel].fields || [];
      setAvailableFields(allFields);
      // Select first 5 fields by default for a good initial preview
      setSelectedFields(allFields.slice(0, 5));
      setReportData([]); // clear old data when model changes
    }
  }, [selectedModel, models]);

  const fetchModels = async () => {
    try {
      const res = await fetch(`/api/report-builder/models`);
      if (!res.ok) throw new Error("Backend route not found");
      const data = await res.json();
      setModels(data);
      setErrorMsg('');
    } catch  {
      setErrorMsg('Failed to connect to Report Builder Engine. Please run stop.bat and start.bat to restart your server!');
    }
  };

  const handleRunQuery = async () => {
    if (selectedFields.length === 0) {
      toast.error("Please select at least one field to generate the report.");
      return;
    }
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch(`/api/report-builder/query`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: selectedModel,
          selectedFields: selectedFields.map(f => f.key),
          limit,
          dateRange: startDate && endDate ? { startDate, endDate } : null
        })
      });
      
      let data;
      try {
        data = await res.json();
      } catch  {
        throw new Error("Invalid response from server. Needs restart.");
      }

      if (data.success) {
        setReportData(data.data);
      } else {
        setErrorMsg("Query Failed: " + data.error);
      }
    } catch (error) {
      setErrorMsg(error.message || 'Failed to run query. Server might need a restart.');
    }
    setLoading(false);
  };

  const handleExportCSV = () => {
    if (!reportData || reportData.length === 0) return;
    const headers = selectedFields.map(f => f.label);
    const rows = reportData.map(row => {
      return selectedFields.map(f => {
        let val = row[f.key];
        if (val === null || val === undefined) return '""';
        if (f.type === 'date') val = new Date(val).toLocaleDateString();
        if (typeof val === 'string') return `"${val.replace(/"/g, '""')}"`;
        return val;
      }).join(",");
    });
    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Advanced_Report_${selectedModel}_${new Date().toISOString().slice(0,10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const toggleField = (field) => {
    if (selectedFields.find(f => f.key === field.key)) {
      setSelectedFields(selectedFields.filter(f => f.key !== field.key));
    } else {
      setSelectedFields([...selectedFields, field]);
    }
  };

  const selectAllFields = () => setSelectedFields([...availableFields]);
  const clearAllFields = () => setSelectedFields([]);

  return (
    <div className="dashboard-layout" style={{ height: '100vh', display: 'flex', flexDirection: 'column', overflow: 'hidden', background: 'var(--bg-primary)' }}>
      
      {/* Header */}
      <div style={{ padding: '1.5rem 2rem', background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h2 style={{ fontSize: '1.8rem', fontWeight: '800', margin: 0, display: 'flex', alignItems: 'center', gap: '0.75rem', color: 'var(--text-primary)' }}>
            <LayoutGrid className="text-accent" size={28} /> Advanced Report Engine
          </h2>
          <p style={{ margin: '0.25rem 0 0 0', color: 'var(--text-secondary)', fontSize: '0.95rem' }}>
            Build custom data extracts across all system modules and relations
          </p>
        </div>
        <div style={{ display: 'flex', gap: '1rem' }}>
          <button 
            onClick={handleRunQuery} 
            disabled={loading}
            style={{
              padding: '0.6rem 1.2rem', borderRadius: '8px', background: 'var(--accent-primary)', color: 'white',
              border: 'none', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: loading ? 'not-allowed' : 'pointer',
              opacity: loading ? 0.7 : 1, transition: 'all 0.2s', boxShadow: '0 4px 12px rgba(99, 102, 241, 0.3)'
            }}
          >
            {loading ? <span className="spinner" style={{width: 16, height: 16, border: '2px solid white', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 1s linear infinite'}}/> : <Play size={18} />} 
            {loading ? 'Processing...' : 'Execute Query'}
          </button>
          
          <button 
            onClick={handleExportCSV} 
            disabled={reportData.length === 0}
            style={{
              padding: '0.6rem 1.2rem', borderRadius: '8px', background: reportData.length === 0 ? 'var(--bg-tertiary)' : '#10b981', color: 'white',
              border: 'none', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: reportData.length === 0 ? 'not-allowed' : 'pointer',
              opacity: reportData.length === 0 ? 0.5 : 1, transition: 'all 0.2s', boxShadow: reportData.length > 0 ? '0 4px 12px rgba(16, 185, 129, 0.3)' : 'none'
            }}
          >
            <Download size={18} /> Export CSV
          </button>
        </div>
      </div>

      {errorMsg && (
        <div style={{ margin: '1rem 2rem', padding: '1rem', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid #ef4444', borderRadius: '8px', color: '#ef4444', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <AlertCircle size={20} />
          <span style={{ fontWeight: 500 }}>{errorMsg}</span>
        </div>
      )}

      {/* Main Workspace */}
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden', padding: '1.5rem 2rem', gap: '2rem' }}>
        
        {/* Left Side: Builder Controls */}
        <div style={{ width: '400px', display: 'flex', flexDirection: 'column', gap: '1.5rem', overflowY: 'auto', paddingRight: '0.5rem' }}>
          
          {/* Section 1: Data Model */}
          <div style={{ background: 'var(--bg-secondary)', padding: '1.5rem', borderRadius: '12px', border: '1px solid var(--border-subtle)', boxShadow: '0 4px 6px rgba(0,0,0,0.02)' }}>
            <h3 style={{ fontSize: '1.1rem', margin: '0 0 1rem 0', display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600 }}>
              <Database size={18} className="text-accent" /> 1. Select Data Source
            </h3>
            <select 
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value)}
              style={{ width: '100%', padding: '0.75rem', borderRadius: '8px', border: '1px solid var(--border-strong)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '0.95rem', outline: 'none', cursor: 'pointer' }}
            >
              {Object.keys(models).length === 0 && <option>Loading models...</option>}
              {Object.keys(models).map(key => (
                <option key={key} value={key}>{models[key].label}</option>
              ))}
            </select>
          </div>

          {/* Section 2: Filters */}
          <div style={{ background: 'var(--bg-secondary)', padding: '1.5rem', borderRadius: '12px', border: '1px solid var(--border-subtle)', boxShadow: '0 4px 6px rgba(0,0,0,0.02)' }}>
             <h3 style={{ fontSize: '1.1rem', margin: '0 0 1rem 0', display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600 }}>
              <Filter size={18} className="text-accent" /> 2. Apply Filters (Optional)
            </h3>
            <div style={{ display: 'flex', gap: '1rem', marginBottom: '1rem' }}>
               <div style={{ flex: 1 }}>
                 <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>Start Date</label>
                 <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} style={{ width: '100%', padding: '0.6rem', borderRadius: '6px', border: '1px solid var(--border-strong)', background: 'var(--bg-primary)', color: 'var(--text-primary)' }} />
               </div>
               <div style={{ flex: 1 }}>
                 <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>End Date</label>
                 <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} style={{ width: '100%', padding: '0.6rem', borderRadius: '6px', border: '1px solid var(--border-strong)', background: 'var(--bg-primary)', color: 'var(--text-primary)' }} />
               </div>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>Row Limit (Max records)</label>
              <input type="number" value={limit} onChange={e => setLimit(e.target.value)} style={{ width: '100px', padding: '0.6rem', borderRadius: '6px', border: '1px solid var(--border-strong)', background: 'var(--bg-primary)', color: 'var(--text-primary)' }} />
            </div>
          </div>

          {/* Section 3: Field Selector */}
          <div style={{ background: 'var(--bg-secondary)', padding: '1.5rem', borderRadius: '12px', border: '1px solid var(--border-subtle)', boxShadow: '0 4px 6px rgba(0,0,0,0.02)', flex: 1, display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ fontSize: '1.1rem', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600 }}>
                <List size={18} className="text-accent" /> 3. Data Columns
              </h3>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button onClick={selectAllFields} style={{ background: 'none', border: 'none', color: 'var(--accent-primary)', fontSize: '0.8rem', cursor: 'pointer', padding: 0 }}>Select All</button>
                <span style={{ color: 'var(--text-tertiary)' }}>|</span>
                <button onClick={clearAllFields} style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', fontSize: '0.8rem', cursor: 'pointer', padding: 0 }}>Clear</button>
              </div>
            </div>
            
            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
              Select the specific fields and relational data you want to export.
            </p>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', overflowY: 'auto' }}>
              {availableFields.map(field => {
                const isSelected = !!selectedFields.find(f => f.key === field.key);
                return (
                  <div 
                    key={field.key}
                    onClick={() => toggleField(field)}
                    style={{ 
                      padding: '0.5rem 0.75rem', 
                      borderRadius: '20px', 
                      background: isSelected ? 'var(--accent-primary)' : 'var(--bg-primary)',
                      color: isSelected ? '#fff' : 'var(--text-secondary)',
                      border: isSelected ? '1px solid var(--accent-primary)' : '1px solid var(--border-strong)',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      fontSize: '0.85rem',
                      fontWeight: isSelected ? 500 : 400,
                      transition: 'all 0.15s ease',
                      userSelect: 'none'
                    }}
                  >
                    {isSelected ? <CheckCircle2 size={14} /> : <Plus size={14} />}
                    {field.label}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Side: Data Preview Area */}
        <div style={{ flex: 1, background: 'var(--bg-secondary)', borderRadius: '12px', border: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', overflow: 'hidden', boxShadow: '0 8px 16px rgba(0,0,0,0.03)' }}>
          <div style={{ padding: '1.25rem 1.5rem', borderBottom: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(255,255,255,0.02)' }}>
            <h3 style={{ fontSize: '1.1rem', margin: 0, fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <TableIcon size={18} className="text-secondary" /> Live Data Preview
            </h3>
            <span style={{ fontSize: '0.85rem', background: 'var(--bg-tertiary)', padding: '0.2rem 0.6rem', borderRadius: '12px', color: 'var(--text-secondary)' }}>
              {reportData.length} Records Loaded
            </span>
          </div>
          
          <div style={{ flex: 1, overflow: 'auto', background: 'var(--bg-primary)' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead style={{ position: 'sticky', top: 0, background: 'var(--bg-secondary)', zIndex: 10, boxShadow: '0 1px 0 var(--border-subtle)' }}>
                <tr>
                  {selectedFields.length === 0 && <th style={{ padding: '1rem' }}>No columns selected</th>}
                  {selectedFields.map(f => (
                    <th key={f.key} style={{ padding: '0.8rem 1rem', fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: 600, whiteSpace: 'nowrap' }}>
                      {f.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {reportData.length === 0 ? (
                  <tr>
                    <td colSpan={Math.max(1, selectedFields.length)} style={{ textAlign: 'center', padding: '4rem 2rem', color: 'var(--text-tertiary)' }}>
                      <Database size={48} style={{ opacity: 0.2, margin: '0 auto 1rem auto' }} />
                      <p style={{ margin: 0, fontSize: '1.1rem', fontWeight: 500 }}>Ready to generate your report</p>
                      <p style={{ margin: '0.5rem 0 0 0', fontSize: '0.9rem' }}>Configure your data source on the left and hit Execute Query.</p>
                    </td>
                  </tr>
                ) : (
                  reportData.map((row, idx) => (
                    <tr key={idx} style={{ borderBottom: '1px solid var(--border-subtle)', background: idx % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.01)' }}>
                      {selectedFields.map(f => {
                         let val = row[f.key];
                         if (f.type === 'date' && val) val = new Date(val).toLocaleDateString();
                         if (val === null || val === undefined) val = <span style={{color: 'var(--text-tertiary)'}}>-</span>;
                         return (
                           <td key={f.key} style={{ padding: '0.75rem 1rem', fontSize: '0.85rem', color: 'var(--text-primary)', whiteSpace: 'nowrap', maxWidth: '300px', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                             {val}
                           </td>
                         )
                      })}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ReportBuilder;
