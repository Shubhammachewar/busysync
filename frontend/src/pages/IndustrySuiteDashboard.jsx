import React, { useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { 
  Building2, Download, Printer, Zap, Sparkles 
} from 'lucide-react';
import { useIndustry } from '../contexts/IndustryContext';
import { useAuth } from '../contexts/AuthContext';
import toast from 'react-hot-toast';

const CropSchedulerComponent = React.lazy(() => import('../industries/agri/components/CropScheduler'));
const SathiTraceabilityComponent = React.lazy(() => import('../industries/agri/components/SathiTraceability'));
const GoldBhavTickerComponent = React.lazy(() => import('../industries/jewellery/components/GoldBhavTicker'));
const GirviLedgerComponent = React.lazy(() => import('../industries/jewellery/components/GirviLedger'));
const UnitConverterComponent = React.lazy(() => import('../industries/hardware/components/UnitConverter'));
const ContractorCutComponent = React.lazy(() => import('../industries/hardware/components/ContractorCut'));
const BatchExpiryTrackerComponent = React.lazy(() => import('../industries/pharma/components/BatchExpiryTracker'));
const ScheduleH1RegisterComponent = React.lazy(() => import('../industries/pharma/components/ScheduleH1Register'));
const StateExciseRegisterComponent = React.lazy(() => import('../industries/liquor/components/StateExciseRegister'));
const LiquorReportGeneratorComponent = React.lazy(() => import('../industries/liquor/components/LiquorReportGenerator'));
const ItemConfigureComponent = React.lazy(() => import('../industries/liquor/components/ItemConfigure'));
const LiquorCategorySettingsComponent = React.lazy(() => import('../industries/liquor/components/LiquorCategorySettings'));
const BottleSizesBreakupComponent = React.lazy(() => import('../industries/liquor/components/BottleSizesBreakup'));
const ScmCodeMappingComponent = React.lazy(() => import('../industries/liquor/components/ScmCodeMapping'));
const ScmSaleComponent = React.lazy(() => import('../industries/liquor/components/ScmSale'));
const LiquorPosSaleComponent = React.lazy(() => import('../industries/liquor/components/LiquorPosSale'));
const PriceListMasterComponent = React.lazy(() => import('../industries/liquor/components/PriceListMaster'));
const ExcisePurchaseImportComponent = React.lazy(() => import('../industries/liquor/components/ExcisePurchaseImport'));

export default function IndustrySuiteDashboard() {
  const { moduleSlug, tabId } = useParams();
  const navigate = useNavigate();
  const { industryCode, profile, allProfiles, modules, changeActiveIndustry, isAgri, isLiquor, isJewellery, isHardware, isPharma, isGeneral } = useIndustry();
  const { selectedCompany } = useAuth();

  const handleIndustryChange = async (newCode) => {
    if (newCode === industryCode) return;
    await changeActiveIndustry(newCode, selectedCompany?.id);
    const defaultTab = 
      newCode === 'LIQUOR' ? 'pricelist-master' :
      newCode === 'AGRI' ? 'crop-scheduler' :
      newCode === 'JEWELLERY' ? 'gold-rate' :
      newCode === 'HARDWARE' ? 'multi-unit' :
      newCode === 'PHARMA' ? 'batch-expiry-tracker' :
      'barcode-pos';
    navigate(`/industry-suite/${defaultTab}`);
  };

  // Modular industry catalog from active vertical
  const currentIndustryModules = useMemo(() => {
    if (Array.isArray(modules) && modules.length > 0) {
      return modules;
    }
    if (isLiquor) {
      return [
        { id: 'pricelist-master', name: 'Price List Master', icon: '🏷️', category: 'Billing & POS', badge: 'Price A | B | C', desc: 'Brand-wise Multi-Tier Pricing (Price A, B, C) and Debtor Account price list linking.' },
        { id: 'report-generator', name: 'Excise Stock Reports', icon: '📊', category: 'Excise & Compliance', badge: 'FL-2 / CL-3', desc: 'Custom Date & Period Stock Register, Inward TP, Sales, and Closing report with category selection.' },
        { id: 'scm-sale', name: 'SCM Daily Sale', icon: '📈', category: 'Excise & Compliance', badge: 'Excel Offtake', desc: 'Download State Excise SCM daily sale Excel file in statutory format (Cases & Loose bottles).' },
        { id: 'scm-mapping', name: 'SCM Code Mapping', icon: '🏛️', category: 'Excise & Compliance', badge: 'Beer SCM (56)', desc: 'Official State Excise Supply Chain Management (SCM) item code mapping & Busy ERP link for Beer & Liquor.' },
        { id: 'itemconfigure', name: 'Item Configuration', icon: '🏷️', category: 'Inventory & Setup', badge: 'Busy Mapping', desc: 'Configure Busy items with Brand Name, Liquor Category, Subcategory, Bottle Size, In Case, and State Excise SCM Code.' },
        { id: 'bottle-sizes', name: 'Bottle Sizes & Breakup', icon: '🍾', category: 'Inventory & Setup', badge: '750 / 375 / 180ml', desc: 'Master carton packing breakup into Quarts (750ml), Pints (375ml), and Nips (180ml) SKU ledgers.' },
        { id: 'liquor-master', name: 'Master Configuration', icon: '⚙️', category: 'Inventory & Setup', badge: 'Brands & Categories', desc: 'Configure Liquor Categories, Subcategories, Brands, Bottle Sizes, and Statutory Master parameters.' }
      ];
    }
    return [
      { id: 'crop-scheduler', name: 'Crop Advisory & Scheduler', icon: '🌱', badge: 'Weather & Spray', desc: 'Crop growth cycle spray advisory, weather alerts, and seed-to-harvest schedules.', link: '/crop-scheduler' },
      { id: 'sathi-integration', name: 'Sathi Seed Traceability', icon: '🏛️', badge: 'Govt Sathi', desc: 'Direct integration with central government seed portal for lot verification & QR tagging.', link: '/sathi-integration' },
    ];
  }, [modules, isLiquor]);

  const defaultModuleForVertical = 
    isLiquor ? 'pricelist-master' :
    isAgri ? 'crop-scheduler' :
    isJewellery ? 'gold-rate' :
    isHardware ? 'multi-unit' :
    isPharma ? 'batch-expiry-tracker' :
    'crop-scheduler';

  const activeSlug = moduleSlug || tabId || defaultModuleForVertical || currentIndustryModules[0]?.id;

  const activeModule = currentIndustryModules.find(m => m.id === activeSlug) || currentIndustryModules[0] || {};

  const handleExportCSV = () => {
    toast.success(`Exporting ${activeModule.name || 'module'} report to CSV...`);
  };

  const handlePrint = () => {
    window.print();
  };

  const suiteDisplayName = profile.label?.toLowerCase().includes('suite') 
    ? profile.label 
    : `${profile.label} Suite`;

  const isLiquorActive = isLiquor || ['pos-sale', 'liquor-pos', 'pos', 'pricelist-master', 'price-list', 'report-generator', 'liquor-reports', 'scm-sale', 'scm-sales', 'itemconfigure', 'item-configure', 'scm-mapping', 'scm-codes', 'scm', 'bottle-sizes', 'bottle-breakup', 'liquor-master', 'liquor-settings', 'category-settings', 'excise-purchase', 'purchase-import'].includes(activeSlug);

  if (activeSlug === 'pos-sale' || activeSlug === 'liquor-pos' || activeSlug === 'pos') {
    return <LiquorPosSaleComponent defaultFullScreen={true} />;
  }

  if (activeSlug === 'excise-purchase' || activeSlug === 'purchase-import') {
    return <ExcisePurchaseImportComponent />;
  }

  return (
    <div className="page-wrapper animate-fade-in">
      
      {/* ── 1. PAGE HEADER (MINIMALIST & CLEAN) ── */}
      <div className="page-header" style={{ marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center', justifyContent: 'space-between' }}>
        <div className="page-header-left">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
            <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', margin: 0 }}>
              <Building2 size={24} color="var(--accent-primary)" />
              {suiteDisplayName}
            </h1>
            {isLiquorActive && (
              <>
                <span className="badge badge-info" style={{ fontSize: '0.7rem' }}>
                  FL-2 / CL-3
                </span>
                <span className="badge badge-success" style={{ fontSize: '0.7rem' }}>
                  <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#10b981', display: 'inline-block', marginRight: '4px' }} />
                  Live BDS Sync
                </span>
              </>
            )}
          </div>
          <p className="page-subtitle" style={{ margin: '0.25rem 0 0 0' }}>
            {isLiquorActive 
              ? 'Multi-tier Price Lists (A/B/C), State Excise Stock Register, and SCM Offtake'
              : (profile.tagline || 'Specialized Industry Workflows & Real-time BUSY Sync')}
          </p>
        </div>

        <div className="page-header-right" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          {/* Industry Type Selector Dropdown */}
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.45rem',
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-md, 8px)',
            padding: '0.2rem 0.5rem'
          }}>
            <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Industry:
            </span>
            <select
              value={industryCode}
              onChange={(e) => handleIndustryChange(e.target.value)}
              style={{
                background: 'var(--bg-primary)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-subtle)',
                borderRadius: '6px',
                padding: '0.25rem 0.6rem',
                fontSize: '0.8rem',
                fontWeight: 700,
                cursor: 'pointer',
                outline: 'none'
              }}
              title="Change active industry module"
            >
              <option value="LIQUOR">🍾 Liquor & Bar</option>
              <option value="AGRI">🌾 Agriculture & Seeds</option>
              <option value="JEWELLERY">💍 Jewellery & Bullion</option>
              <option value="HARDWARE">🔩 Hardware & Sanitary</option>
              <option value="PHARMA">💊 Pharma & Healthcare</option>
              <option value="GENERAL">🏪 General Retail</option>
            </select>
          </div>

          {selectedCompany?.name && (
            <span style={{
              fontSize: '0.78rem',
              color: 'var(--text-secondary)',
              background: 'var(--bg-secondary)',
              padding: '0.35rem 0.75rem',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-subtle)',
              fontWeight: 600
            }}>
              {selectedCompany.name} ({selectedCompany.code || selectedCompany.companyCode})
            </span>
          )}

          {isLiquorActive && (
            <>
              <button
                type="button"
                onClick={() => navigate('/liquor-pos')}
                className="btn btn-primary btn-sm"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontWeight: 600, fontSize: '0.8rem' }}
                title="Launch Counter POS Terminal"
              >
                <Zap size={14} /> POS Counter
              </button>
              <button
                type="button"
                onClick={() => navigate('/excise-purchase')}
                className="btn btn-secondary btn-sm"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.8rem' }}
                title="Excise Transit Pass Import"
              >
                <Download size={14} /> Excise Inward
              </button>
            </>
          )}

          <button
            type="button"
            onClick={handleExportCSV}
            className="btn btn-secondary btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.8rem' }}
          >
            <Download size={14} /> Export CSV
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="btn btn-secondary btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.8rem' }}
          >
            <Printer size={14} /> Print
          </button>
        </div>
      </div>

      {/* ── 2. MINIMALIST SINGLE TAB BAR ── */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.4rem',
        padding: '0.35rem',
        background: 'var(--bg-secondary)',
        border: '1px solid var(--border-subtle)',
        borderRadius: 'var(--radius-lg, 12px)',
        marginBottom: '1.25rem',
        overflowX: 'auto',
        scrollbarWidth: 'none'
      }}>
        {currentIndustryModules.map(mod => {
          const isActive = mod.id === activeSlug;
          return (
            <button
              key={mod.id}
              type="button"
              onClick={() => {
                if (mod.link) {
                  navigate(mod.link);
                } else {
                  navigate(`/industry-suite/${mod.id}`);
                }
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                padding: '0.55rem 1rem',
                borderRadius: 'var(--radius-md, 8px)',
                fontSize: '0.82rem',
                fontWeight: isActive ? 700 : 500,
                color: isActive ? '#ffffff' : 'var(--text-secondary)',
                background: isActive ? 'var(--accent-primary)' : 'transparent',
                border: 'none',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                transition: 'all 0.15s ease',
                boxShadow: isActive ? '0 2px 8px rgba(59, 130, 246, 0.3)' : 'none'
              }}
            >
              <span style={{ fontSize: '1rem', lineHeight: 1 }}>{mod.icon}</span>
              <span>{mod.name}</span>
            </button>
          );
        })}
      </div>

      {/* ── 4. ACTIVE MODULE CONTENT WORKSPACE ── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>

        {/* ── Specialized Interactive Components per Module ── */}

        <React.Suspense fallback={<div className="card" style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>Loading vertical module...</div>}>
          {/* 0. AGRI: CROP SCHEDULER */}
          {activeSlug === 'crop-scheduler' && (
            <CropSchedulerComponent />
          )}

          {/* 0. AGRI: SATHI SEED TRACEABILITY */}
          {(activeSlug === 'sathi-traceability' || activeSlug === 'sathi-integration') && (
            <SathiTraceabilityComponent />
          )}

          {/* 1. LIQUOR SUITE: MATRIX POS SALE (pos-sale) */}
          {(activeSlug === 'pos-sale' || activeSlug === 'liquor-pos' || activeSlug === 'pos') && (
            <LiquorPosSaleComponent />
          )}

          {/* 1. LIQUOR SUITE: PRICE LIST MASTER (PRICE A | B | C) & ACCOUNT BINDING */}
          {(activeSlug === 'pricelist-master' || activeSlug === 'price-list' || activeSlug === 'pricelists' || activeSlug === 'price-lists') && (
            <PriceListMasterComponent />
          )}

          {/* 1. LIQUOR SUITE: REPORT GENERATOR (STATE EXCISE REGISTER) */}
          {(activeSlug === 'report-generator' || activeSlug === 'liquor-reports' || activeSlug === 'state-excise') && (
            <LiquorReportGeneratorComponent />
          )}

          {/* 1. LIQUOR SUITE: ITEM CONFIGURATION (itemconfigure) */}
          {(activeSlug === 'itemconfigure' || activeSlug === 'item-configure') && (
            <ItemConfigureComponent />
          )}

          {/* 1. LIQUOR SUITE: STATE EXCISE SCM CODE MAPPING */}
          {(activeSlug === 'scm-mapping' || activeSlug === 'scm-codes' || activeSlug === 'scm') && (
            <ScmCodeMappingComponent />
          )}

          {/* 1. LIQUOR SUITE: STATE EXCISE SCM SALE EXCEL GENERATOR */}
          {(activeSlug === 'scm-sale' || activeSlug === 'scm-sales') && (
            <ScmSaleComponent />
          )}

          {/* 1. LIQUOR SUITE: LIQUOR MASTER CONFIGURATION */}
          {(activeSlug === 'liquor-master' || activeSlug === 'liquor-settings' || activeSlug === 'settings' || activeSlug === 'category-settings') && (
            <LiquorCategorySettingsComponent />
          )}

          {/* 1. LIQUOR SUITE: BOTTLE SIZES & BREAKUP LEDGER */}
          {(activeSlug === 'bottle-sizes' || activeSlug === 'bottle-breakup') && (
            <BottleSizesBreakupComponent />
          )}

          {/* 1. LIQUOR SUITE: EXCISE PURCHASE IMPORT (TP PASTE & PARSE) */}
          {(activeSlug === 'excise-purchase' || activeSlug === 'purchase-import') && (
            <ExcisePurchaseImportComponent />
          )}
          {/* 2. JEWELLERY: DAILY GOLD RATE BHAV & CALCULATOR */}
          {(activeSlug === 'gold-rate' || activeSlug === 'gross-net-weight') && (
            <GoldBhavTickerComponent />
          )}

          {/* 2. JEWELLERY: GIRVI / GOLD MORTGAGE LOAN LEDGER */}
          {activeSlug === 'girvi-loan' && (
            <GirviLedgerComponent />
          )}

          {/* 3. HARDWARE: MULTI-UNIT CONVERSIONS */}
          {activeSlug === 'multi-unit' && (
            <UnitConverterComponent />
          )}

          {/* 3. HARDWARE: CONTRACTOR / INFLUENCER CUT LEDGER */}
          {activeSlug === 'contractor-cut' && (
            <ContractorCutComponent />
          )}

          {/* 4. PHARMA: BATCH EXPIRY TRACKER & RETURN DEBIT NOTES */}
          {activeSlug === 'batch-expiry-tracker' && (
            <BatchExpiryTrackerComponent />
          )}

          {/* 4. PHARMA: SCHEDULE H1 NARCOTICS & FORM 20/21 REGISTER */}
          {(activeSlug === 'schedule-h1' || activeSlug === 'drug-licence-form') && (
            <ScheduleH1RegisterComponent />
          )}
        </React.Suspense>

        {/* Generic Ledger fallback for any other sub-tab */}
        {!['pos-sale', 'liquor-pos', 'pos', 'crop-scheduler', 'sathi-traceability', 'sathi-integration', 'state-excise', 'report-generator', 'liquor-reports', 'itemconfigure', 'item-configure', 'scm-mapping', 'scm-codes', 'scm', 'scm-sale', 'scm-sales', 'liquor-master', 'liquor-settings', 'settings', 'category-settings', 'bottle-sizes', 'bottle-breakup', 'excise-purchase', 'purchase-import', 'gold-rate', 'gross-net-weight', 'girvi-loan', 'multi-unit', 'contractor-cut', 'batch-expiry-tracker', 'schedule-h1', 'drug-licence-form'].includes(activeSlug) && (
          <div className="card" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <Sparkles size={20} color={profile.themeColor} />
              <h3 style={{ fontSize: '1rem', fontWeight: 800, margin: 0 }}>
                {activeModule.name} — Live Industry Ledger
              </h3>
            </div>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: 0 }}>
              {activeModule.desc} Fully integrated with Busy ERP synchronization and real-time ledger accounting.
            </p>
            <div style={{
              background: 'var(--bg-tertiary)',
              border: 'var(--border-subtle)',
              borderRadius: '8px',
              padding: '1.25rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.75rem'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  Active Module Audit & Reconciliation Records
                </span>
                <span style={{ fontSize: '0.72rem', background: `${profile.themeColor}22`, color: profile.themeColor, padding: '0.2rem 0.6rem', borderRadius: '999px', fontWeight: 800 }}>
                  Active in {selectedCompany?.name || 'Workspace'}
                </span>
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', lineHeight: 1.6 }}>
                Records and transaction entries matching this schema are automatically tagged and isolated under <strong>{profile.label} ({profile.code})</strong>.
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
