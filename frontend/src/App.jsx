import React, { useEffect, lazy, Suspense } from 'react';
import { io } from 'socket.io-client';
import useStore from './store/useStore';
import { BrowserRouter, Routes, Route, } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from './queryClient';
import { Toaster, toast } from 'react-hot-toast';

import './styles/design-system.css';
import './App.css';

// ── Eager imports (always needed) ──────────────────────────────────────────
import ErrorBoundary from './components/ErrorBoundary';
import PageLoader from './components/PageLoader';

import Login from './pages/Login';
import NotFound from './pages/NotFound';
import { LedgerProvider } from './contexts/LedgerContext';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { LicenseProvider, useLicense } from './contexts/LicenseContext';
import { LanguageProvider } from './contexts/LanguageContext';
import { IndustryProvider } from './contexts/IndustryContext';
import { PrivacyProvider } from './contexts/PrivacyContext';
import SystemLockScreen from './components/SystemLockScreen';
import FeatureGuard from './components/FeatureGuard';

// ── Lazy page imports (route-level code splitting) ──────────────────────────
const ExecutiveDashboard        = lazy(() => import('./pages/ExecutiveDashboard'));
const SalesAnalytics            = lazy(() => import('./pages/SalesAnalytics'));
const PurchaseAnalytics         = lazy(() => import('./pages/PurchaseAnalytics'));
const InventoryDashboard        = lazy(() => import('./pages/InventoryDashboard'));
const CustomerDashboard         = lazy(() => import('./pages/CustomerDashboard'));
const SupplierDashboard         = lazy(() => import('./pages/SupplierDashboard'));
const PartyAnalyticsDashboard   = lazy(() => import('./pages/PartyAnalyticsDashboard'));
const ItemAnalyticsDashboard    = lazy(() => import('./pages/ItemAnalyticsDashboard'));
const CrmDashboard              = lazy(() => import('./pages/CrmDashboard'));
const GstDashboard              = lazy(() => import('./pages/GstDashboard'));
const GovernmentReport          = lazy(() => import('./pages/GovernmentReport'));
const ManufacturedwiseSaleData  = lazy(() => import('./pages/ManufacturedwiseSaleData'));
const ManufacturingStudio       = lazy(() => import('./pages/ManufacturingStudio'));
const PnlDashboard              = lazy(() => import('./pages/PnlDashboard'));
const BalanceSheet              = lazy(() => import('./pages/BalanceSheet'));
const CashFlow                  = lazy(() => import('./pages/CashFlow'));
const PaymentAnalytics          = lazy(() => import('./pages/PaymentAnalytics'));
const StockMovement             = lazy(() => import('./pages/StockMovement'));
const StockAgingDashboard       = lazy(() => import('./pages/StockAgingDashboard'));
const OutstandingAnalytics      = lazy(() => import('./pages/OutstandingAnalytics'));
const OverdueInterest           = lazy(() => import('./pages/OverdueInterest'));
const ExpiryDashboard           = lazy(() => import('./pages/ExpiryDashboard'));
const SettingsDashboard         = lazy(() => import('./pages/SettingsDashboard'));
const LoyaltyDashboard          = lazy(() => import('./pages/LoyaltyDashboard'));
const SmartReminders            = lazy(() => import('./pages/SmartReminders'));
const SathiIntegration          = lazy(() => import('./pages/SathiIntegration'));
const SmartMessaging            = lazy(() => import('./pages/SmartMessaging'));
const SentHistory               = lazy(() => import('./pages/SentHistory'));
const ContactManager            = lazy(() => import('./pages/ContactManager'));
const WhatsAppManager           = lazy(() => import('./pages/WhatsAppManager'));
const CropScheduler             = lazy(() => import('./pages/CropScheduler'));
const CustomerFeedback          = lazy(() => import('./pages/CustomerFeedback'));
const OccasionsManager          = lazy(() => import('./pages/OccasionsManager'));
const AiCfoDashboard            = lazy(() => import('./pages/AiCfoDashboard'));
const CustomerPassbook          = lazy(() => import('./pages/CustomerPassbook'));
const DiscountPlanner           = lazy(() => import('./pages/DiscountPlanner'));
const ReportBuilder             = lazy(() => import('./pages/ReportBuilder'));
const CustomerRetentionDashboard = lazy(() => import('./pages/CustomerRetentionDashboard'));
const DayBook                     = lazy(() => import('./pages/DayBook'));
const BusyOnWeb                   = lazy(() => import('./pages/BusyOnWeb'));
const TransitSlipGenerator        = lazy(() => import('./pages/TransitSlipGenerator'));
const OnlineDelivery                = lazy(() => import('./pages/OnlineDelivery'));
const PosCustomerDisplay          = lazy(() => import('./pages/PosCustomerDisplay'));
const DigitalStorefront           = lazy(() => import('./pages/DigitalStorefront'));
const ProfitabilityDashboard      = lazy(() => import('./pages/ProfitabilityDashboard'));
const VyapaarCreditDashboard      = lazy(() => import('./pages/VyapaarCreditDashboard'));


import DashboardLayout from './components/DashboardLayout';

const AppContent = () => {
  const { token, loading } = useAuth();
  const { loading: licenseLoading } = useLicense();

  const [forceReady, setForceReady] = React.useState(false);

  React.useEffect(() => {
    // 1.2s absolute ceiling timeout to ensure prompt visual rendering
    const timer = setTimeout(() => setForceReady(true), 1200);
    return () => clearTimeout(timer);
  }, []);

  // Public bypass for customer self-service passbook magic links and dual-screen customer display
  const pathname = typeof window !== 'undefined' ? (window.location.pathname || '') : '';
  const hash = typeof window !== 'undefined' ? (window.location.hash || '') : '';
  const hostname = typeof window !== 'undefined' ? (window.location.hostname || '') : '';

  // Multi-subdomain detection: passbook.busysync.in, store.busysync.in, app.busysync.in
  const isPassbookDomain = hostname.startsWith('passbook.');
  const isStoreDomain = hostname.startsWith('store.') || hostname.startsWith('catalog.');
  const search = typeof window !== 'undefined' ? (window.location.search || '') : '';
  const isPassbookQuery = search.includes('c=') || search.includes('token=') || search.includes('acc=');

  // Customer Passbook is active on explicit passbook links (/p/:token, /passbook/:token, or passbook domain with ?c=phone)
  // Standard routes (/login, /, /dashboard, etc.) render the full BusySync ERP application
  const isPassbookRoute = 
    pathname.startsWith('/p/') || 
    pathname === '/p' || 
    pathname.startsWith('/passbook/') || 
    pathname === '/passbook' ||
    (isPassbookDomain && isPassbookQuery);

  const isCustomerDisplayRoute = 
    pathname.includes('pos-customer-display') || 
    hash.includes('pos-customer-display');

  if (isCustomerDisplayRoute) {
    return (
      <BrowserRouter>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/pos-customer-display" element={<PosCustomerDisplay />} />
            <Route path="*" element={<PosCustomerDisplay />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    );
  }

  if (isPassbookRoute) {
    return (
      <BrowserRouter>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/p/:token" element={<CustomerPassbook />} />
            <Route path="/p" element={<CustomerPassbook />} />
            <Route path="/passbook/:token" element={<CustomerPassbook />} />
            <Route path="/passbook" element={<CustomerPassbook />} />
            <Route path="*" element={<CustomerPassbook />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    );
  }

  const isStoreRoute = 
    isStoreDomain ||
    pathname.startsWith('/store') || 
    pathname === '/store' || 
    pathname.startsWith('/catalog') || 
    pathname === '/catalog' ||
    hash.includes('store') ||
    hash.includes('catalog');

  if (isStoreRoute) {
    return (
      <BrowserRouter>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/store/:companyCode" element={<DigitalStorefront />} />
            <Route path="/store" element={<DigitalStorefront />} />
            <Route path="/catalog/:companyCode" element={<DigitalStorefront />} />
            <Route path="/catalog" element={<DigitalStorefront />} />
            <Route path="*" element={<DigitalStorefront />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    );
  }

  // Prevent API and backend asset paths from ever rendering the admin dashboard or login screen
  if (pathname.startsWith('/api/') || pathname.startsWith('/uploads/')) {
    window.location.replace('/');
    return null;
  }

  // Immediate fast-path: If user has no active token, render Login immediately without blocking on cold boot
  if (!token) {
    return <Login />;
  }

  if ((loading || licenseLoading) && !forceReady) {
    return (
      <div style={{ 
        height: '100vh', 
        width: '100vw', 
        display: 'flex', 
        flexDirection: 'column',
        alignItems: 'center', 
        justifyContent: 'center', 
        background: 'radial-gradient(circle at 50% 40%, #1e1b4b 0%, #090d16 80%)', 
        color: '#f8fafc', 
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        userSelect: 'none'
      }}>
        <div style={{
          width: 52,
          height: 52,
          borderRadius: '50%',
          border: '3px solid rgba(99, 102, 241, 0.2)',
          borderTopColor: '#6366f1',
          animation: 'spin 1s linear infinite',
          marginBottom: 18
        }} />
        <div style={{ fontSize: '1.25rem', fontWeight: 800, letterSpacing: '-0.02em', marginBottom: 6 }}>
          BusySync ERP Suite
        </div>
        <div style={{ fontSize: '0.85rem', color: '#94a3b8' }}>
          Loading workspace session...
        </div>
      </div>
    );
  }

  if (!token) {
    return <Login />;
  }

  // Helper: wrap a lazy element in Suspense + ErrorBoundary
  const safePage = (element) => (
    <ErrorBoundary>
      <Suspense fallback={<PageLoader />}>
        {element}
      </Suspense>
    </ErrorBoundary>
  );

  // Helper: wrap element in FeatureGuard so direct URL navigation to disabled modules is blocked
  const guardedPage = (featureId, element) => (
    <FeatureGuard featureId={featureId}>
      {safePage(element)}
    </FeatureGuard>
  );

  return (
    <LedgerProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<DashboardLayout />}>
            <Route index element={safePage(<ExecutiveDashboard />)} />
            <Route path="sales"              element={safePage(<SalesAnalytics />)} />
            <Route path="purchase"           element={safePage(<PurchaseAnalytics />)} />
            <Route path="inventory"          element={safePage(<InventoryDashboard />)} />
            <Route path="customer"           element={safePage(<CustomerDashboard />)} />
            <Route path="supplier"           element={guardedPage('supplier_portal', <SupplierDashboard />)} />
            <Route path="party-analytics"    element={guardedPage('party_analytics', <PartyAnalyticsDashboard />)} />
            <Route path="item-analytics"     element={safePage(<ItemAnalyticsDashboard />)} />
            <Route path="whatsapp-suite"     element={guardedPage('whatsapp_crm', <CrmDashboard />)} />
            <Route path="whatsapp-suite/automation"    element={guardedPage('whatsapp_automation', <CrmDashboard initialTab="automation" />)} />
            <Route path="whatsapp-suite/settings"      element={guardedPage('whatsapp_crm', <CrmDashboard initialTab="settings" />)} />
            <Route path="whatsapp-suite/credit-breach" element={guardedPage('credit_breach', <CrmDashboard initialTab="credit-breach" />)} />
            <Route path="whatsapp-suite/daily-closing" element={guardedPage('daily_closing', <CrmDashboard initialTab="daily-closing" />)} />
            <Route path="whatsapp-suite/passbook"      element={guardedPage('customer_passbook', <CrmDashboard initialTab="passbook" />)} />
            <Route path="whatsapp-suite/adsense"       element={guardedPage('adsense_sponsor', <CrmDashboard initialTab="adsense" />)} />
            <Route path="crm"                element={guardedPage('whatsapp_crm', <CrmDashboard />)} />
            <Route path="p/:token"           element={guardedPage('customer_passbook', <CustomerPassbook />)} />
            <Route path="passbook/:token"    element={guardedPage('customer_passbook', <CustomerPassbook />)} />
            <Route path="gst"                element={guardedPage('gst_reports', <GstDashboard />)} />
            <Route path="government-report" element={guardedPage('gst_reports', <GovernmentReport />)} />
            <Route path="manufactured-sales" element={guardedPage('brand_analytics', <ManufacturedwiseSaleData />)} />
            <Route path="profitability"     element={safePage(<ProfitabilityDashboard />)} />
            <Route path="credit-score"      element={safePage(<VyapaarCreditDashboard />)} />
            <Route path="pnl"               element={guardedPage('financial_statements', <PnlDashboard />)} />
            <Route path="balance-sheet"     element={guardedPage('financial_statements', <BalanceSheet />)} />
            <Route path="ai-cfo"            element={guardedPage('ai_cfo', <AiCfoDashboard />)} />
            <Route path="cash-flow"         element={guardedPage('financial_statements', <CashFlow />)} />
            <Route path="payment-analytics" element={guardedPage('payment_analytics', <PaymentAnalytics />)} />
            <Route path="discount-planner"  element={guardedPage('discount_planner', <DiscountPlanner />)} />
            <Route path="report-builder"    element={guardedPage('report_builder', <ReportBuilder />)} />
            <Route path="stock-movement"    element={guardedPage('stock_velocity', <StockMovement />)} />
            <Route path="stock-aging"       element={guardedPage('stock_aging', <StockAgingDashboard />)} />
            <Route path="expiry"            element={guardedPage('expiry_manager', <ExpiryDashboard />)} />
            <Route path="outstanding"       element={guardedPage('outstanding_analytics', <OutstandingAnalytics />)} />
            <Route path="overdue-interest"  element={safePage(<OverdueInterest />)} />
            <Route path="sathi-integration" element={guardedPage('sathi_integration', <SathiIntegration />)} />
            <Route path="smart-reminders"   element={guardedPage('smart_reminders', <SmartReminders />)} />
            <Route path="smart-messaging"   element={guardedPage('whatsapp_crm', <SmartMessaging />)} />
            <Route path="sent-history"      element={guardedPage('whatsapp_crm', <SentHistory />)} />
            <Route path="contact-manager"   element={guardedPage('contact_manager', <ContactManager />)} />
            <Route path="retention"         element={guardedPage('customer_retention', <CustomerRetentionDashboard />)} />
            <Route path="whatsapp-manager"  element={guardedPage('whatsapp_manager', <WhatsAppManager />)} />
            <Route path="occasions"         element={guardedPage('occasions_feedback', <OccasionsManager />)} />
            <Route path="feedback"          element={guardedPage('occasions_feedback', <CustomerFeedback />)} />
            <Route path="crop-scheduler"    element={guardedPage('crop_scheduler', <CropScheduler />)} />
            <Route path="loyalty"           element={guardedPage('loyalty', <LoyaltyDashboard />)} />
            <Route path="settings"          element={safePage(<SettingsDashboard />)} />
            <Route path="day-book"          element={guardedPage('day_book', <DayBook />)} />
            <Route path="busy-on-web"       element={safePage(<BusyOnWeb />)} />
            <Route path="tally-on-web"      element={safePage(<BusyOnWeb initialSoftware="TALLY" />)} />
            <Route path="pos-customer-display" element={<PosCustomerDisplay />} />
            <Route path="transit-slip"      element={safePage(<TransitSlipGenerator />)} />
            <Route path="online-delivery"   element={safePage(<OnlineDelivery />)} />
            <Route path="store"             element={safePage(<DigitalStorefront />)} />
            <Route path="manufacturing"     element={safePage(<ManufacturingStudio />)} />

            {/* 404 catch-all for unknown sub-routes */}
            <Route path="*" element={<NotFound />} />
          </Route>
          {/* 404 catch-all for top-level unknown routes */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </LedgerProvider>
  );
};

function App() {
  const setSocketConnected = useStore((state) => state.setSocketConnected);
  const setSyncing = useStore((state) => state.setSyncing);

  useEffect(() => {
    const socket = io(``);
    
    socket.on('connect', () => setSocketConnected(true));
    socket.on('disconnect', () => setSocketConnected(false));
    
    socket.on('sync_progress', (_data) => {
       setSyncing(true);
    });
    
    const invalidateFrontendCaches = () => {
       queryClient.invalidateQueries();
       window.__busysyncClearApiCache?.();
    };

    socket.on('sync_complete', (_data) => {
       setSyncing(false);
       invalidateFrontendCaches();
       toast.success('Live data synced successfully!', { id: 'live_sync', duration: 3000 });
    });

    socket.on('adv_sync_complete', () => {
       setSyncing(false);
       invalidateFrontendCaches();
    });

    socket.on('data_updated', () => {
       invalidateFrontendCaches();
    });

    socket.on('bds_company_switched', (data) => {
       invalidateFrontendCaches();
       window.dispatchEvent(new CustomEvent('busysync:bds-company-switched', { detail: data }));
    });

    socket.on('bds_delta_synced', (data) => {
       invalidateFrontendCaches();
       window.dispatchEvent(new CustomEvent('busysync:bds-delta-synced', { detail: data }));
    });

    socket.on('bds_fast_synced', (data) => {
       invalidateFrontendCaches();
       window.dispatchEvent(new CustomEvent('busysync:bds-fast-synced', { detail: data }));
    });

    const handleCompanyChange = () => {
       queryClient.clear();
       queryClient.resetQueries();
       window.__busysyncClearApiCache?.();
    };
    window.addEventListener('busysync:company-changed', handleCompanyChange);

    return () => {
      socket.disconnect();
      window.removeEventListener('busysync:company-changed', handleCompanyChange);
    };
  }, [setSocketConnected, setSyncing]);

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <LicenseProvider>
            <LanguageProvider>
              <IndustryProvider>
                <PrivacyProvider>
                  <Toaster position="bottom-right" reverseOrder={false} />
                  <AppContent />
                </PrivacyProvider>
              </IndustryProvider>
            </LanguageProvider>
          </LicenseProvider>
        </AuthProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;
