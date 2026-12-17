import React, { useState, useEffect } from 'react';
import {
  Database, Server, FolderOpen, HardDrive, Layers, ShieldCheck, Globe,
  Zap, ArrowRight, CheckCircle2, Clock, Activity, RefreshCw, FileText
} from 'lucide-react';
import toast from 'react-hot-toast';

const CONNECTORS = [
  {
    id: 'busy',
    name: 'BUSY Accounting ERP',
    letter: 'B',
    color: '#10b981',
    badge: 'Live BDS & Access',
    icon: Database,
    desc: 'Native direct read/write to COMPXXXX Access (.bds / .mdb) & SQL Server databases with live file change watcher.',
    formats: 'Access BDS / MDB, MS SQL',
    features: ['Real-time BDS Watcher', 'Voucher Sync', 'Ledger Audit Doctor', 'Item Master Mapping']
  },
  {
    id: 'tally',
    name: 'TallyPrime / Tally.ERP 9',
    letter: 'T',
    color: '#f59e0b',
    badge: 'Port 9000 XML',
    icon: Server,
    desc: 'Automated XML Gateway connector supporting bidirectional sync, Tally-to-Busy, and Busy-to-Tally migration.',
    formats: 'XML Gateway HTTP:9000, Tally Data',
    features: ['Direct Port 9000 Gateway', 'Two-Way XML Convert', 'Batch Voucher Export', 'Company Auto-Discovery']
  },
  {
    id: 'adv',
    name: 'AdvPACK / PFA 9.1',
    letter: 'A',
    color: '#8b5cf6',
    badge: 'FoxPro DBF',
    icon: FolderOpen,
    desc: 'High-speed binary reader for PFA 9.1 ($s_*.dat / DBF) multi-firm databases with village aging & karigar reports.',
    formats: 'DBF / $s_*.dat, FoxPro',
    features: ['Non-Exclusive DBF Locks', 'Village Outstanding', 'Expiry Radar', 'DayBook & Cash Register']
  },
  {
    id: 'vyapar',
    name: 'Vyapar Accounting App',
    letter: 'V',
    color: '#06b6d4',
    badge: 'SQLite & Backup',
    icon: HardDrive,
    desc: 'Live connector for Simply Vyapar desktop databases, auto-extracting .vyapar zipped backups and Excel reports.',
    formats: 'SQLite .db, .vyapar, Excel',
    features: ['Auto-Detect %APPDATA%', 'Instant .vyapar Extractor', 'Item & Batch Import', 'Sales Bill Ingestion']
  },
  {
    id: 'marg',
    name: 'Marg ERP 9+',
    letter: 'M',
    color: '#f43f5e',
    badge: 'Pharma & FMCG DBF',
    icon: Layers,
    desc: 'Dedicated connector for Marg ERP 9+ installations (LEDGER.DBF, PROD.DBF, BILL.DBF) and Excel Master books.',
    formats: 'FoxPro DBF, Marg Excel',
    features: ['Pharma Batch & Expiry', 'MRP & Rack Locator', 'Sundry Debtors & GSTIN', 'Sale Bill Register']
  },
  {
    id: 'mybillbook',
    name: 'myBillBook (FloBiz)',
    letter: 'MB',
    color: '#6366f1',
    badge: 'FloBiz SME App',
    icon: ShieldCheck,
    desc: 'Complete sync suite for FloBiz myBillBook desktop SQLite databases, .mbb backups, and GST invoice exports.',
    formats: 'SQLite .db, .mbb, Excel',
    features: ['Desktop %LOCALAPPDATA% Scanner', '.mbb Archive Ingestion', 'Customer Passbook Link', 'Voucher Items Sync']
  },
  {
    id: 'universal',
    name: 'Universal / Cloud ERP',
    letter: 'U',
    color: '#0284c7',
    badge: 'Excel & REST Webhook',
    icon: Globe,
    desc: 'Universal smart column mapper for Zoho Books, QuickBooks, Miracle, RealBooks, Excel/CSV and real-time Webhooks.',
    formats: 'Excel (.xlsx/.xls), CSV, JSON Webhook',
    features: ['Fuzzy Header Auto-Match', 'Real-Time REST Webhook', 'Custom Column Dropdowns', 'Any Accounting Software']
  }
];

const SyncConnectorsHub = ({ onSelectConnector }) => {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.75rem', width: '100%' }}>
      {/* ── HEADER HERO ── */}
      <div style={{
        padding: '2rem',
        background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.12) 0%, rgba(6, 182, 212, 0.08) 50%, rgba(139, 92, 246, 0.12) 100%)',
        border: '1px solid var(--glass-border)',
        borderRadius: '1.25rem',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '1.5rem'
      }}>
        <div style={{ maxWidth: '680px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', marginBottom: '0.5rem' }}>
            <span style={{
              padding: '0.2rem 0.65rem', borderRadius: '999px', fontSize: '0.72rem', fontWeight: 800,
              background: 'rgba(16, 185, 129, 0.2)', color: '#10b981', border: '1px solid rgba(16, 185, 129, 0.4)'
            }}>
              7 Native Softwares Supported
            </span>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>• Zero-Data-Loss Multi-ERP Engine</span>
          </div>
          <h2 style={{ margin: 0, fontSize: '1.65rem', fontWeight: 800, letterSpacing: '-0.02em', color: 'var(--text-primary)' }}>
            Sync Connectors Central Hub
          </h2>
          <p style={{ margin: '0.5rem 0 0 0', color: 'var(--text-secondary)', fontSize: '0.92rem', lineHeight: 1.6 }}>
            Connect, import, and harmonize data across India&apos;s leading ERP and GST billing applications. Automatically trigger WhatsApp billing, party passbooks, and real-time remote dashboards regardless of which software your client uses.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          <div style={{
            background: 'var(--bg-elevated)', padding: '0.85rem 1.25rem', borderRadius: 'var(--radius-md)',
            border: '1px solid var(--border-subtle)', textAlign: 'center', minWidth: '95px'
          }}>
            <span style={{ fontSize: '1.4rem', fontWeight: 800, color: '#10b981', display: 'block' }}>7</span>
            <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>Connectors</span>
          </div>
          <div style={{
            background: 'var(--bg-elevated)', padding: '0.85rem 1.25rem', borderRadius: 'var(--radius-md)',
            border: '1px solid var(--border-subtle)', textAlign: 'center', minWidth: '95px'
          }}>
            <span style={{ fontSize: '1.4rem', fontWeight: 800, color: '#06b6d4', display: 'block' }}>100%</span>
            <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>Auto-Detect</span>
          </div>
        </div>
      </div>

      {/* ── CONNECTOR CARDS GRID ── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
        gap: '1.25rem'
      }}>
        {CONNECTORS.map(conn => {
          const Icon = conn.icon;
          return (
            <div
              key={conn.id}
              onClick={() => onSelectConnector && onSelectConnector(conn.id)}
              style={{
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border-subtle)',
                borderRadius: '1.15rem',
                padding: '1.5rem',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                position: 'relative',
                overflow: 'hidden'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = conn.color;
                e.currentTarget.style.transform = 'translateY(-2px)';
                e.currentTarget.style.boxShadow = `0 8px 24px ${conn.color}20`;
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = 'var(--border-subtle)';
                e.currentTarget.style.transform = 'none';
                e.currentTarget.style.boxShadow = 'none';
              }}
            >
              <div>
                {/* Top Badge & Letter */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                    <div style={{
                      width: '38px', height: '38px', borderRadius: '10px',
                      background: `${conn.color}20`, color: conn.color,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontWeight: 900, fontSize: '0.95rem', border: `1.5px solid ${conn.color}40`
                    }}>
                      {conn.letter}
                    </div>
                    <div>
                      <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                        {conn.name}
                      </h3>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>{conn.formats}</span>
                    </div>
                  </div>

                  <span style={{
                    fontSize: '0.68rem', fontWeight: 800, padding: '0.2rem 0.5rem',
                    borderRadius: '999px', background: `${conn.color}15`, color: conn.color,
                    border: `1px solid ${conn.color}35`
                  }}>
                    {conn.badge}
                  </span>
                </div>

                <p style={{ margin: '0 0 1rem 0', fontSize: '0.825rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                  {conn.desc}
                </p>

                {/* Features Pills */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginBottom: '1.25rem' }}>
                  {conn.features.map((feat, i) => (
                    <span
                      key={i}
                      style={{
                        fontSize: '0.68rem',
                        padding: '0.15rem 0.45rem',
                        borderRadius: '4px',
                        background: 'var(--bg-primary)',
                        border: '1px solid var(--border-subtle)',
                        color: 'var(--text-tertiary)'
                      }}
                    >
                      {feat}
                    </span>
                  ))}
                </div>
              </div>

              {/* Bottom Jump Button */}
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingTop: '0.85rem',
                borderTop: '1px solid var(--border-subtle)',
                fontSize: '0.8rem',
                fontWeight: 700,
                color: conn.color
              }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <Icon size={14} /> Open Connector
                </span>
                <ArrowRight size={14} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default SyncConnectorsHub;

