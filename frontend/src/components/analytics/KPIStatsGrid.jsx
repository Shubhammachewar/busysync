import React, { useState } from 'react';
import { 
  Activity, ShieldCheck, Shield, ShieldAlert, Award, ShoppingCart, 
  ShoppingBag, ArrowDownRight, ArrowUpRight, IndianRupee, Clock, 
  AlertTriangle, TrendingUp, TrendingDown, HelpCircle, X, CheckCircle, 
  ChevronRight, Gauge, RefreshCw, Zap
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useLanguage } from '../../contexts/LanguageContext';
import { getPartyText } from '../../utils/partyAnalyticsI18n';

const KPIStatsGrid = ({ data }) => {
  const { language } = useLanguage();
  const t = (key, params) => getPartyText(language, key, params);

  const [showScoreModal, setShowScoreModal] = useState(false);
  const fmt = (v) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v || 0);

  const containerVariants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.06 }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 12 },
    show: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 320, damping: 26 } }
  };

  const kpis = data?.kpis || {};
  const account = data?.account || {};
  const aging = kpis.aging || { current: 0, days31_60: 0, days61_90: 0, days90_plus: 0 };
  const scoreBreakdown = kpis.scoreBreakdown || [];

  const healthColor = kpis.partyHealth >= 75 ? 'var(--accent-success)' : kpis.partyHealth >= 45 ? 'var(--accent-warning)' : 'var(--accent-danger)';
  const healthBg = kpis.partyHealth >= 75 ? 'var(--badge-green-bg)' : kpis.partyHealth >= 45 ? 'var(--badge-amber-bg)' : 'var(--badge-red-bg)';
  const healthBadgeClass = kpis.partyHealth >= 75 ? 'badge-green' : kpis.partyHealth >= 45 ? 'badge-amber' : 'badge-red';

  const riskLabel = kpis.riskLevel === 'Low' ? t('lowRisk') : kpis.riskLevel === 'Medium' ? t('mediumRisk') : t('highRisk');
  const riskColor = kpis.riskLevel === 'Low' ? 'var(--accent-success)' : kpis.riskLevel === 'Medium' ? 'var(--accent-warning)' : 'var(--accent-danger)';
  const riskBadgeClass = kpis.riskLevel === 'Low' ? 'badge-green' : kpis.riskLevel === 'Medium' ? 'badge-amber' : 'badge-red';

  const velocityLabel = kpis.paymentVelocityTrend === 'IMPROVING' 
    ? t('velocityImproving') 
    : kpis.paymentVelocityTrend === 'DETERIORATING' 
    ? t('velocityDeteriorating') 
    : t('velocityStable');

  const getPillarLabel = (pillarName) => {
    if (pillarName?.includes('DSO') || pillarName?.includes('Payment')) return t('pillarDso');
    if (pillarName?.includes('Aging') || pillarName?.includes('Overdue')) return t('pillarAging');
    if (pillarName?.includes('Return') || pillarName?.includes('Dispute')) return t('pillarReturns');
    if (pillarName?.includes('Loyalty') || pillarName?.includes('Regularity')) return t('pillarLoyalty');
    return pillarName;
  };

  return (
    <motion.div variants={containerVariants} initial="hidden" animate="show">
      
      {/* 🌟 4 EXECUTIVE PREDICTIVE & BEHAVIORAL INTELLIGENCE CARDS 🌟 */}
      <div className="page-grid" style={{ marginBottom: '1.25rem' }}>
        
        {/* Card 1: 4-Pillar Explainable Health Score 2.0 */}
        <motion.div variants={itemVariants} className="pg-3">
          <div className="stat-card" style={{ borderLeft: `4px solid ${healthColor}` }}>
            <div className="stat-icon" style={{ background: healthBg, color: healthColor }}>
              <Activity size={22} />
            </div>
            <div className="stat-body">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="stat-label">{t('healthScoreTitle')}</span>
                <button
                  type="button"
                  onClick={() => setShowScoreModal(true)}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'var(--accent-primary)',
                    cursor: 'pointer',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.2rem',
                    padding: 0
                  }}
                  title="Click to view 4-pillar scorecard breakdown"
                >
                  <HelpCircle size={13} /> {t('explain')}
                </button>
              </div>

              <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.25rem', marginTop: '0.2rem' }}>
                <span className="stat-value" style={{ color: healthColor, fontSize: '1.65rem' }}>
                  {kpis.partyHealth || 75}
                </span>
                <span style={{ fontSize: '0.85rem', color: 'var(--text-tertiary)', fontWeight: 600 }}>/ 100</span>
              </div>

              {/* Visual Health Gauge Bar */}
              <div style={{ width: '100%', height: '5px', background: 'var(--bg-tertiary)', borderRadius: '3px', marginTop: '0.4rem', overflow: 'hidden' }}>
                <div style={{ width: `${kpis.partyHealth || 75}%`, height: '100%', background: healthColor, borderRadius: '3px', transition: 'width 0.8s ease-out' }} />
              </div>

              <div style={{ marginTop: '0.45rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                <span className={`badge ${riskBadgeClass}`} style={{ fontSize: '0.66rem', padding: '0.12rem 0.45rem' }}>
                  {riskLabel}
                </span>
                <span style={{ color: 'var(--text-tertiary)' }}>
                  {t('returnsRatio')}: <strong style={{ color: 'var(--text-secondary)' }}>{((kpis.saleToReturnRatio || 0) * 100).toFixed(1)}%</strong>
                </span>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Card 2: Credit Limit & Aging Utilization Meter */}
        <motion.div variants={itemVariants} className="pg-3">
          <div className="stat-card" style={{ borderLeft: `4px solid ${kpis.creditUtilization > 100 ? 'var(--accent-danger)' : kpis.creditUtilization > 75 ? 'var(--accent-warning)' : 'var(--accent-primary)'}` }}>
            <div className="stat-icon blue">
              <Gauge size={22} />
            </div>
            <div className="stat-body">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="stat-label">{t('creditLimitAgingTitle')}</span>
                {account.creditDays && (
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', fontWeight: 600 }}>
                    {t('daysTerms', { days: account.creditDays })}
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.35rem', marginTop: '0.2rem' }}>
                <span className="stat-value" style={{ color: 'var(--text-primary)', fontSize: '1.35rem' }}>
                  {fmt(kpis.amountReceivable)}
                </span>
                <span style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>
                  / {account.creditLimit > 0 ? fmt(account.creditLimit) : t('noLimit')}
                </span>
              </div>

              {/* Credit Utilization Bar */}
              <div style={{ width: '100%', height: '5px', background: 'var(--bg-tertiary)', borderRadius: '3px', marginTop: '0.4rem', overflow: 'hidden' }}>
                <div 
                  style={{ 
                    width: `${Math.min(100, kpis.creditUtilization || 0)}%`, 
                    height: '100%', 
                    background: kpis.creditUtilization > 100 ? 'var(--accent-danger)' : kpis.creditUtilization > 75 ? 'var(--accent-warning)' : 'var(--accent-primary)',
                    borderRadius: '3px', 
                    transition: 'width 0.8s ease-out' 
                  }} 
                />
              </div>

              {/* Aging Buckets Chips */}
              <div style={{ display: 'flex', gap: '0.3rem', marginTop: '0.45rem', flexWrap: 'wrap' }}>
                <span className="badge badge-green" style={{ fontSize: '0.64rem', padding: '0.1rem 0.4rem' }} title="0-30 Days current">
                  {t('aging0to30')}: {fmt(aging.current)}
                </span>
                {aging.days31_60 > 0 && (
                  <span className="badge badge-amber" style={{ fontSize: '0.64rem', padding: '0.1rem 0.4rem' }} title="31-60 Days due">
                    {t('aging31to60')}: {fmt(aging.days31_60)}
                  </span>
                )}
                {aging.days90_plus > 0 && (
                  <span className="badge badge-red" style={{ fontSize: '0.64rem', padding: '0.1rem 0.4rem' }} title="Critical 90+ Days overdue">
                    {t('aging90plus')}: {fmt(aging.days90_plus)}
                  </span>
                )}
              </div>
            </div>
          </div>
        </motion.div>

        {/* Card 3: Buying Cadence & Churn Alert */}
        <motion.div variants={itemVariants} className="pg-3">
          <div className="stat-card" style={{ borderLeft: `4px solid ${kpis.isChurnRisk ? 'var(--accent-danger)' : 'var(--accent-success)'}` }}>
            <div className={`stat-icon ${kpis.isChurnRisk ? 'red' : 'green'}`}>
              <Clock size={22} />
            </div>
            <div className="stat-body">
              <span className="stat-label">{t('purchaseCadenceTitle')}</span>
              
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.35rem', marginTop: '0.2rem' }}>
                <span className="stat-value" style={{ color: 'var(--text-primary)', fontSize: '1.35rem' }}>
                  {kpis.buyingCadenceDays ? t('cadenceEvery', { days: kpis.buyingCadenceDays }) : t('irregular')}
                </span>
              </div>

              {/* Churn Risk Badge */}
              <div style={{ marginTop: '0.4rem' }}>
                <span className={`badge ${kpis.isChurnRisk ? 'badge-red' : 'badge-green'}`} style={{ fontSize: '0.66rem', padding: '0.15rem 0.5rem' }}>
                  {kpis.isChurnRisk ? <AlertTriangle size={11} /> : <CheckCircle size={11} />}
                  {kpis.isChurnRisk ? t('churnRiskBadge') : t('activeBuyerBadge')}
                </span>
              </div>

              <span className="stat-meta" style={{ marginTop: '0.35rem', fontSize: '0.72rem' }}>
                {kpis.daysSinceLastPurchase !== null 
                  ? t('lastPurchasedDaysAgo', { days: kpis.daysSinceLastPurchase }) 
                  : t('noPurchaseRecords')}
              </span>
            </div>
          </div>
        </motion.div>

        {/* Card 4: Payment Velocity & Collection Turnaround (DSO) */}
        <motion.div variants={itemVariants} className="pg-3">
          <div className="stat-card" style={{ borderLeft: `4px solid ${kpis.paymentVelocityTrend === 'DETERIORATING' ? 'var(--accent-danger)' : kpis.paymentVelocityTrend === 'IMPROVING' ? 'var(--accent-success)' : 'var(--accent-primary)'}` }}>
            <div className="stat-icon purple">
              <Zap size={22} />
            </div>
            <div className="stat-body">
              <span className="stat-label">{t('collectionTurnaroundTitle')}</span>
              
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.35rem', marginTop: '0.2rem' }}>
                <span className="stat-value" style={{ color: 'var(--badge-purple-text)', fontSize: '1.35rem' }}>
                  {kpis.avgPaymentDays ? t('avgCycleDays', { days: kpis.avgPaymentDays }) : t('immediateCycle')}
                </span>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>{t('avgCycle')}</span>
              </div>

              {/* Velocity Trend Badge */}
              <div style={{ marginTop: '0.4rem' }}>
                <span className={`badge ${kpis.paymentVelocityTrend === 'IMPROVING' ? 'badge-green' : kpis.paymentVelocityTrend === 'DETERIORATING' ? 'badge-red' : 'badge-purple'}`} style={{ fontSize: '0.66rem', padding: '0.15rem 0.5rem' }}>
                  {kpis.paymentVelocityTrend === 'IMPROVING' ? <TrendingUp size={11} /> : kpis.paymentVelocityTrend === 'DETERIORATING' ? <TrendingDown size={11} /> : <RefreshCw size={11} />}
                  {t('paymentVelocity')}: {velocityLabel}
                </span>
              </div>

              <span className="stat-meta" style={{ marginTop: '0.35rem', fontSize: '0.72rem' }}>
                {t('suggestedLimit')}: <strong style={{ color: 'var(--text-secondary)' }}>{fmt(kpis.suggestedCreditLimit)}</strong>
              </span>
            </div>
          </div>
        </motion.div>

      </div>

      {/* 💼 6-CARD FINANCIAL TRANSACTION MATRIX 💼 */}
      <div className="page-grid" style={{ marginBottom: '1.5rem' }}>
        
        <motion.div variants={itemVariants} className="pg-4">
          <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-success)' }}>
            <div className="stat-icon green"><ShoppingCart size={20} /></div>
            <div className="stat-body">
              <span className="stat-label">{t('totalSalesTitle')}</span>
              <span className="stat-value" style={{ color: 'var(--accent-success)' }}>{fmt(kpis.totalSales)}</span>
              <span className="stat-meta positive">{t('totalSalesMeta')}</span>
            </div>
          </div>
        </motion.div>

        <motion.div variants={itemVariants} className="pg-4">
          <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-warning)' }}>
            <div className="stat-icon amber"><ShoppingBag size={20} /></div>
            <div className="stat-body">
              <span className="stat-label">{t('totalPurchasesTitle')}</span>
              <span className="stat-value" style={{ color: 'var(--accent-warning)' }}>{fmt(kpis.totalPurchases)}</span>
              <span className="stat-meta">{t('totalPurchasesMeta')}</span>
            </div>
          </div>
        </motion.div>

        <motion.div variants={itemVariants} className="pg-4">
          <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-primary)' }}>
            <div className="stat-icon blue"><ArrowDownRight size={20} /></div>
            <div className="stat-body">
              <span className="stat-label">{t('totalReceiptsTitle')}</span>
              <span className="stat-value" style={{ color: 'var(--accent-primary)' }}>{fmt(kpis.totalReceipts)}</span>
              <span className="stat-meta positive">{t('totalReceiptsMeta')}</span>
            </div>
          </div>
        </motion.div>

        <motion.div variants={itemVariants} className="pg-4">
          <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-danger)' }}>
            <div className="stat-icon red"><ArrowUpRight size={20} /></div>
            <div className="stat-body">
              <span className="stat-label">{t('totalPaymentsTitle')}</span>
              <span className="stat-value" style={{ color: 'var(--accent-danger)' }}>{fmt(kpis.totalPayments)}</span>
              <span className="stat-meta">{t('totalPaymentsMeta')}</span>
            </div>
          </div>
        </motion.div>

        <motion.div variants={itemVariants} className="pg-4">
          <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-success)' }}>
            <div className="stat-icon green"><IndianRupee size={20} /></div>
            <div className="stat-body">
              <span className="stat-label">{t('amountReceivableTitle')}</span>
              <span className="stat-value" style={{ color: 'var(--accent-success)' }}>{fmt(kpis.amountReceivable)}</span>
              <span className="stat-meta positive">
                {kpis.amountReceivable > 0 ? t('receivablePartyOwes') : t('receivableNoDues')}
              </span>
            </div>
          </div>
        </motion.div>

        <motion.div variants={itemVariants} className="pg-4">
          <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-danger)' }}>
            <div className="stat-icon red"><IndianRupee size={20} /></div>
            <div className="stat-body">
              <span className="stat-label">{t('amountPayableTitle')}</span>
              <span className="stat-value" style={{ color: 'var(--accent-danger)' }}>{fmt(kpis.amountPayable)}</span>
              <span className="stat-meta warning">
                {kpis.amountPayable > 0 ? t('payableYouOwe') : t('payableFullySettled')}
              </span>
            </div>
          </div>
        </motion.div>

      </div>

      {/* 📊 EXPLAINABLE 4-PILLAR HEALTH SCORECARD MODAL 📊 */}
      <AnimatePresence>
        {showScoreModal && (
          <div 
            className="modal-overlay"
            onClick={() => setShowScoreModal(false)}
          >
            <motion.div 
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="modal-content"
              style={{ maxWidth: '560px' }}
              onClick={e => e.stopPropagation()}
            >
              <div className="modal-header">
                <div>
                  <h2 style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '1.1rem' }}>
                    <Activity size={20} color="var(--accent-primary)" /> {t('scorecardTitle')}
                  </h2>
                  <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>
                    {t('scorecardSubtitle')}
                  </p>
                </div>
                <button className="modal-close" onClick={() => setShowScoreModal(false)}>
                  <X size={18} />
                </button>
              </div>

              <div style={{ padding: '1.25rem' }}>
                {/* Total Score Header */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'var(--bg-tertiary)', padding: '1rem 1.25rem', borderRadius: 'var(--radius-lg)', marginBottom: '1.25rem', border: '1px solid var(--border-subtle)' }}>
                  <div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 700 }}>
                      {t('totalWeightedScore')}
                    </div>
                    <div style={{ fontSize: '1.8rem', fontWeight: 900, color: healthColor }}>
                      {kpis.partyHealth} <span style={{ fontSize: '1rem', color: 'var(--text-tertiary)' }}>/ 100</span>
                    </div>
                  </div>
                  <span className={`badge ${riskBadgeClass}`} style={{ fontSize: '0.78rem', padding: '0.3rem 0.8rem' }}>
                    {riskLabel} {t('creditRiskSuffix')}
                  </span>
                </div>

                {/* 4 Pillars Breakdown */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  {scoreBreakdown.map((item, idx) => (
                    <div key={idx} style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: '0.75rem 1rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.3rem' }}>
                        <span style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                          {getPillarLabel(item.pillar)}
                        </span>
                        <span style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--accent-primary)' }}>
                          {item.score} / {item.max} pts
                        </span>
                      </div>
                      <div style={{ width: '100%', height: '5px', background: 'var(--bg-tertiary)', borderRadius: '2.5px', overflow: 'hidden', marginBottom: '0.35rem' }}>
                        <div style={{ width: `${(item.score / item.max) * 100}%`, height: '100%', background: 'var(--accent-primary)', borderRadius: '2.5px' }} />
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                        {item.desc}
                      </div>
                    </div>
                  ))}
                </div>

                <div style={{ marginTop: '1.25rem', textAlign: 'right' }}>
                  <button className="btn btn-secondary" onClick={() => setShowScoreModal(false)}>
                    {t('closeScorecard')}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </motion.div>
  );
};

export default KPIStatsGrid;
