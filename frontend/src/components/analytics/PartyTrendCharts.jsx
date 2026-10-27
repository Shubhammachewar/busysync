import React from 'react';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, 
  ResponsiveContainer, Legend, Cell 
} from 'recharts';
import { 
  TrendingUp, Layers, Tag, Package, AlertCircle, 
  ArrowUpRight, ArrowDownRight, Sparkles 
} from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';
import { getPartyText } from '../../utils/partyAnalyticsI18n';

const CATEGORY_COLORS = [
  '#10b981', '#3b82f6', '#8b5cf6', '#f59e0b', 
  '#ec4899', '#06b6d4', '#6366f1', '#14b8a6'
];

const PartyTrendCharts = ({ monthlyTrend = [], categories = [], aging = {}, partyName = 'Party' }) => {
  const { language } = useLanguage();
  const t = (key, params) => getPartyText(language, key, params);

  const fmt = (v) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v || 0);

  const CustomTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
      return (
        <div style={{
          background: 'var(--bg-elevated, var(--bg-secondary))',
          border: '1px solid var(--border-strong)',
          borderRadius: 'var(--radius-md)',
          padding: '0.65rem 0.95rem',
          boxShadow: 'var(--shadow-md)',
          fontSize: '0.8rem'
        }}>
          <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.35rem' }}>{label}</div>
          {payload.map((entry, index) => (
            <div key={index} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.2rem' }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: entry.color, display: 'inline-block' }} />
              <span style={{ color: 'var(--text-secondary)' }}>{entry.name}:</span>
              <strong style={{ color: 'var(--text-primary)' }}>{fmt(entry.value)}</strong>
            </div>
          ))}
        </div>
      );
    }
    return null;
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.4fr) minmax(320px, 1fr)', gap: '1.25rem', marginBottom: '1.5rem' }}>
      
      {/* 📊 CHART 1: MONTHLY SALES VS RECEIPTS TREND 📊 */}
      <div className="content-card" style={{ padding: '1.25rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <TrendingUp size={18} color="var(--accent-primary)" /> {t('monthlyBillingVsCollections')}
            </h3>
            <p style={{ margin: '0.15rem 0 0 0', fontSize: '0.76rem', color: 'var(--text-tertiary)' }}>
              {t('billingCollectionsDesc')}
            </p>
          </div>
          <span className="badge badge-sky" style={{ fontSize: '0.7rem' }}>
            {t('lastNMonths', { count: monthlyTrend.length })}
          </span>
        </div>

        {monthlyTrend.length === 0 ? (
          <div style={{ height: 260, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-tertiary)', fontSize: '0.85rem' }}>
            {t('noMonthlyHistory')}
          </div>
        ) : (
          <div style={{ width: '100%', height: 260 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyTrend} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                <XAxis dataKey="month" stroke="var(--text-tertiary)" fontSize={11} tickLine={false} />
                <YAxis stroke="var(--text-tertiary)" fontSize={11} tickLine={false} tickFormatter={(v) => `₹${v >= 1000 ? Math.round(v/1000) + 'k' : v}`} />
                <Tooltip content={<CustomTooltip />} />
                <Legend wrapperStyle={{ fontSize: '0.78rem', paddingTop: '0.5rem' }} />
                <Bar dataKey="sales" name={t('salesBilledLegend')} fill="var(--accent-success)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="receipts" name={t('receiptsCollectedLegend')} fill="var(--accent-primary)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* 🏷️ CHART 2: PRODUCT CATEGORY BASKET AFFINITY 🏷️ */}
      <div className="content-card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <Layers size={18} color="var(--accent-primary)" /> {t('categoryAffinityTitle')}
              </h3>
              <p style={{ margin: '0.15rem 0 0 0', fontSize: '0.76rem', color: 'var(--text-tertiary)' }}>
                {t('categoryAffinityDesc', { party: partyName })}
              </p>
            </div>
            <Sparkles size={16} color="var(--accent-warning)" />
          </div>

          {categories.length === 0 ? (
            <div style={{ height: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-tertiary)', fontSize: '0.85rem' }}>
              {t('noCategoriesRecorded')}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', maxHeight: '250px', overflowY: 'auto', paddingRight: '0.25rem' }}>
              {categories.slice(0, 6).map((cat, idx) => {
                const color = CATEGORY_COLORS[idx % CATEGORY_COLORS.length];
                return (
                  <div key={cat.category} style={{ background: 'var(--bg-tertiary)', borderRadius: 'var(--radius-md)', padding: '0.5rem 0.75rem', border: '1px solid var(--border-subtle)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.3rem', fontSize: '0.8rem' }}>
                      <span style={{ fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                        <span style={{ width: 8, height: 8, borderRadius: '50%', background: color, display: 'inline-block' }} />
                        {cat.category}
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <span style={{ color: 'var(--text-secondary)' }}>{fmt(cat.amount)}</span>
                        <strong style={{ color }}>{cat.percentage}%</strong>
                      </div>
                    </div>
                    {/* Progress Bar */}
                    <div style={{ width: '100%', height: '5px', background: 'var(--bg-secondary)', borderRadius: '2.5px', overflow: 'hidden' }}>
                      <div style={{ width: `${cat.percentage}%`, height: '100%', background: color, borderRadius: '2.5px' }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {categories.length > 0 && (
          <div style={{ marginTop: '0.75rem', fontSize: '0.72rem', color: 'var(--text-tertiary)', borderTop: '1px solid var(--border-subtle)', paddingTop: '0.5rem', display: 'flex', justifyContent: 'space-between' }}>
            <span>Top Preference: <strong style={{ color: 'var(--text-primary)' }}>{categories[0]?.category}</strong></span>
            <span>{categories.length} Total Groups</span>
          </div>
        )}
      </div>

    </div>
  );
};

export default PartyTrendCharts;
