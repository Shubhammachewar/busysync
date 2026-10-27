import React from 'react';
import { PieChart, Pie, Cell, Tooltip as RechartsTooltip, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid } from 'recharts';

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899'];

export default function ContactAnalytics({ townAnalytics = [] }) {
  const dataList = Array.isArray(townAnalytics) ? townAnalytics : [];
  
  const topByCount = [...dataList]
    .sort((a, b) => (b.count || 0) - (a.count || 0))
    .slice(0, 5);

  const topBySales = [...dataList]
    .sort((a, b) => (b.totalRevenue || b.totalSales || 0) - (a.totalRevenue || a.totalSales || 0))
    .slice(0, 5)
    .map(item => ({
      town: item.town || 'Unassigned',
      totalSales: item.totalRevenue || item.totalSales || 0
    }));

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem', marginBottom: '1.5rem' }}>
      <div className="glass-panel" style={{ padding: '1.5rem' }}>
        <h3 style={{ fontSize: '1rem', marginBottom: '1rem', color: 'var(--text-primary)', fontWeight: 600 }}>Top Towns by Customers</h3>
        <div style={{ height: '200px' }}>
          {topByCount.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={topByCount} dataKey="count" nameKey="town" cx="50%" cy="50%" outerRadius={70} fill="#8884d8" label={({name, percent}) => `${name} ${(percent * 100).toFixed(0)}%`}>
                  {topByCount.map((entry, index) => <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />)}
                </Pie>
                <RechartsTooltip contentStyle={{ background: 'var(--glass-bg)', border: '1px solid var(--glass-border)', borderRadius: '8px', color: 'var(--text-primary)' }} itemStyle={{ color: 'var(--text-primary)' }} />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-tertiary)', fontSize: '0.85rem' }}>
              No town data available
            </div>
          )}
        </div>
      </div>
      
      <div className="glass-panel" style={{ padding: '1.5rem' }}>
        <h3 style={{ fontSize: '1rem', marginBottom: '1rem', color: 'var(--text-primary)', fontWeight: 600 }}>Top Towns by Sales (Lifetime)</h3>
        <div style={{ height: '200px' }}>
          {topBySales.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={topBySales} layout="vertical" margin={{ top: 5, right: 30, left: 40, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--glass-border-subtle)" horizontal={false} />
                <XAxis type="number" tickFormatter={(val) => `₹${val/1000}k`} stroke="var(--text-tertiary)" fontSize={12} />
                <YAxis dataKey="town" type="category" stroke="var(--text-tertiary)" fontSize={12} width={80} />
                <RechartsTooltip formatter={(value) => `₹${value.toLocaleString('en-IN')}`} contentStyle={{ background: 'var(--glass-bg)', border: '1px solid var(--glass-border)', borderRadius: '8px', color: 'var(--text-primary)' }} cursor={{fill: 'var(--glass-bg-subtle)'}} />
                <Bar dataKey="totalSales" fill="#10b981" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-tertiary)', fontSize: '0.85rem' }}>
              No sales data available
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
