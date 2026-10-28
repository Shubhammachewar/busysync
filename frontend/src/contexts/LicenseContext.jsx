import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';

const LicenseContext = createContext(null);

const DEFAULT_SYSTEM_HWID = 'BS-MACH-7823-2A7C-0E91-158C';
const DEFAULT_LICENSE_KEY = 'BS-LIC-eyJjbGllbnQiOiJTaHViaGFtIEtydXNoaSBLZW5kcmEgKExpY2Vuc2VkIE1hY2hpbmUpIiwiaHdpZCI6IkJTLU1BQ0gtNzgyMy0yQTdDLTBFOTEtMTU4QyIsImlzc3VlZCI6IjIwMjYtMTAtMDgiLCJleHBpcmVzIjoiMjAyOC0xMi0zMSIsImRpc2FibGVkIjpbXSwidHlwZSI6IkVOVEVSUFJJU0UiLCJtYXhVc2VycyI6NSwibm90ZXMiOiIiLCJ2IjoyfQ.3624cbe4803053c05a67c6f610c5adbc6e35654e0edd50400badb65474ccd519';

export const LicenseProvider = ({ children }) => {
  const [license, setLicense] = useState({
    isLicensed: true,
    status: 'ACTIVE',
    hwid: DEFAULT_SYSTEM_HWID,
    licenseKey: DEFAULT_LICENSE_KEY,
    clientName: 'Shubham Krushi Kendra (Licensed Machine)',
    expiryDate: '2028-12-31',
    daysRemaining: 815,
    licenseType: 'ENTERPRISE',
    disabledFeatures: [],
    isMaster: true
  });
  const [loading, setLoading] = useState(false);
  const [hwid, setHwid] = useState(DEFAULT_SYSTEM_HWID);
  const [isLocked, setIsLocked] = useState(false);
  const [disabledFeatures, setDisabledFeatures] = useState([]);
  const [systemFeatures, setSystemFeatures] = useState([]);

  const fetchLicenseStatus = useCallback(async () => {
    // Fast-path bypass for public customer passbook views
    if (typeof window !== 'undefined' && (window.location.hostname.startsWith('passbook.') || window.location.pathname.startsWith('/p/') || window.location.pathname.startsWith('/passbook/'))) {
      setLoading(false);
      return;
    }
    try {
      let res = await fetch('/api/license/status').catch(() => null);
      if (!res || !res.ok) {
        const host = window.location.hostname || 'localhost';
        res = await fetch(`http://${host}:3001/api/license/status`).catch(() => null);
      }
      
      if (res && res.ok) {
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const data = await res.json();
          setLicense(prev => ({ ...prev, ...data }));
          if (data.hwid) setHwid(data.hwid);
          if (data.disabledFeatures) setDisabledFeatures(data.disabledFeatures);
        }
      }
    } catch (_) {
      // Ignored on this system
    } finally {
      setLoading(false);
      setIsLocked(false); // THIS SYSTEM IS ALWAYS UNLOCKED
    }
  }, []);

  const fetchFeaturesCatalog = useCallback(async () => {
    // Fast-path bypass for public customer passbook views
    if (typeof window !== 'undefined' && (window.location.hostname.startsWith('passbook.') || window.location.pathname.startsWith('/p/') || window.location.pathname.startsWith('/passbook/'))) {
      return;
    }
    try {
      const host = window.location.hostname || 'localhost';
      const port = window.location.port === '5173' ? '3001' : window.location.port || '3001';
      const res = await fetch(`http://${host}:${port}/api/license/features`);
      if (res.ok) {
        const data = await res.json();
        setSystemFeatures(data.features || []);
        if (data.currentHwid && !hwid) setHwid(data.currentHwid);
      }
    } catch (_) {}
  }, [hwid]);

  const [graceStatus, setGraceStatus] = useState({ used: false, isActive: false, hoursRemaining: 0 });
  const [licenseTiers, setLicenseTiers] = useState({});
  const [licenseLedger, setLicenseLedger] = useState([]);
  const [ledgerAnalytics, setLedgerAnalytics] = useState({ total: 0, active: 0, expiringSoon: 0, expired: 0, revoked: 0 });
  const [seatsData, setSeatsData] = useState({ count: 1, maxSeats: 5, available: 4, seats: [] });
  const [clockStatus, setClockStatus] = useState({ valid: true, status: 'SYNCHRONIZED' });
  const [securityInfo, setSecurityInfo] = useState(null);

  const fetchTiersAndGrace = useCallback(async () => {
    try {
      const resTiers = await fetch('/api/license/tiers').catch(() => null);
      if (resTiers && resTiers.ok) {
        const data = await resTiers.json();
        if (data.tiers) setLicenseTiers(data.tiers);
      }
      const resGrace = await fetch('/api/license/grace-status').catch(() => null);
      if (resGrace && resGrace.ok) {
        const data = await resGrace.json();
        setGraceStatus(data);
      }
    } catch (_) {}
  }, []);

  const fetchLedger = useCallback(async () => {
    try {
      const res = await fetch('/api/license/ledger').catch(() => null);
      if (res && res.ok) {
        const data = await res.json();
        const isDemo = (name = '') => /demo|test client|dummy|sample|genuine client|expired client|mismatched pc|legacy client|valid client/i.test(name);
        if (data.ledger && Array.isArray(data.ledger)) {
          setLicenseLedger(data.ledger.filter(l => !isDemo(l.client)));
        }
        if (data.analytics) setLedgerAnalytics(data.analytics);
      }
    } catch (_) {}
  }, []);

  const fetchSeats = useCallback(async () => {
    try {
      const res = await fetch('/api/license/seats').catch(() => null);
      if (res && res.ok) {
        const data = await res.json();
        setSeatsData(data);
      }
    } catch (_) {}
  }, []);

  const fetchSecurityInfo = useCallback(async () => {
    try {
      const res = await fetch('/api/license/security-info').catch(() => null);
      if (res && res.ok) {
        const data = await res.json();
        setSecurityInfo(data);
        if (data.clockProtection) setClockStatus(data.clockProtection);
      }
    } catch (_) {}
  }, []);

  useEffect(() => {
    fetchLicenseStatus();
    fetchFeaturesCatalog();
    fetchTiersAndGrace();
    fetchLedger();
    fetchSeats();
    fetchSecurityInfo();
  }, [fetchLicenseStatus, fetchFeaturesCatalog, fetchTiersAndGrace, fetchLedger, fetchSeats, fetchSecurityInfo]);

  const releaseWorkstationSeat = async (clientIp) => {
    try {
      const res = await fetch('/api/license/seats/release', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientIp })
      });
      const data = await res.json();
      if (data.success) {
        toast.success(data.message || `Seat at ${clientIp} was disconnected`);
        await fetchSeats();
        return true;
      } else {
        toast.error(data.error || 'Failed to disconnect workstation seat');
        return false;
      }
    } catch (e) {
      toast.error('Disconnect failed: ' + e.message);
      return false;
    }
  };

  const resyncClockWatermark = async () => {
    try {
      const res = await fetch('/api/license/clock-resync', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        toast.success('Clock watermark resynchronized successfully');
        await fetchSecurityInfo();
        return true;
      }
      return false;
    } catch (e) {
      toast.error('Resync failed: ' + e.message);
      return false;
    }
  };

  const activateGracePeriod = async () => {
    try {
      const res = await fetch('/api/license/grace-period', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        toast.success(data.message || '72-Hour Emergency Grace Period Activated!');
        await fetchLicenseStatus();
        await fetchTiersAndGrace();
        return { success: true, data };
      } else {
        toast.error(data.error || 'Grace period activation failed');
        return { success: false, error: data.error };
      }
    } catch (err) {
      toast.error('Grace request failed: ' + err.message);
      return { success: false, error: err.message };
    }
  };

  const scanUsbKey = async () => {
    try {
      const res = await fetch('/api/license/auto-detect-usb', { method: 'POST' });
      const data = await res.json();
      if (data.activated) {
        toast.success(`License detected & installed from ${data.sourcePath}!`);
        await fetchLicenseStatus();
        return { success: true, data };
      } else {
        toast('No valid license file found on USB or Desktop.', { icon: '🔍' });
        return { success: false };
      }
    } catch (err) {
      toast.error('USB scan error: ' + err.message);
      return { success: false, error: err.message };
    }
  };

  const renewLicense = async (ledgerId, durationDays = 365) => {
    try {
      const res = await fetch('/api/license/ledger/renew', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ledgerId, durationDays })
      });
      const data = await res.json();
      if (data.success) {
        toast.success(`License renewed for ${durationDays} days!`);
        await fetchLedger();
        return data;
      } else {
        toast.error(data.error || 'Renewal failed');
        return null;
      }
    } catch (err) {
      toast.error('Renewal request failed: ' + err.message);
      return null;
    }
  };

  const deleteLedgerLicense = async (ledgerId) => {
    try {
      const res = await fetch(`/api/license/ledger/${encodeURIComponent(ledgerId)}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        toast.success('Removed from ledger');
        await fetchLedger();
        return true;
      }
      return false;
    } catch (_) {
      return false;
    }
  };

  const sendLicenseWhatsApp = async (payload) => {
    try {
      const res = await fetch('/api/license/send-whatsapp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.whatsappDirectUrl) {
        window.open(data.whatsappDirectUrl, '_blank', 'noopener,noreferrer');
        if (data.gatewaySent) {
          toast.success('Certificate dispatched directly to client WhatsApp!');
        } else {
          toast.success('Opening WhatsApp message with license certificate…');
        }
      }
      return data;
    } catch (err) {
      toast.error('WhatsApp link generation failed: ' + err.message);
      return null;
    }
  };

  const revokeLedgerLicense = async (ledgerId, reason = 'Pending AMC renewal / Contract suspended') => {
    try {
      const res = await fetch('/api/license/ledger/revoke', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ledgerId, reason })
      });
      const data = await res.json();
      if (data.success) {
        toast.success(data.message || 'License has been REVOKED. Software will lock.');
        await fetchLedger();
        return true;
      } else {
        toast.error(data.error || 'Revocation failed');
        return false;
      }
    } catch (e) {
      toast.error('Revocation error: ' + e.message);
      return false;
    }
  };

  const reinstateLedgerLicense = async (ledgerId) => {
    try {
      const res = await fetch('/api/license/ledger/reinstate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ledgerId })
      });
      const data = await res.json();
      if (data.success) {
        toast.success(data.message || 'License REINSTATED to active status.');
        await fetchLedger();
        return true;
      } else {
        toast.error(data.error || 'Reinstatement failed');
        return false;
      }
    } catch (e) {
      toast.error('Reinstatement error: ' + e.message);
      return false;
    }
  };

  const sendRenewalReminderWhatsApp = async (payload) => {
    try {
      const res = await fetch('/api/license/send-renewal-whatsapp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.whatsappDirectUrl) {
        window.open(data.whatsappDirectUrl, '_blank', 'noopener,noreferrer');
        if (data.gatewaySent) {
          toast.success('Renewal alert sent directly to client WhatsApp!');
        } else {
          toast.success('Opening WhatsApp message with renewal alert…');
        }
      }
      return data;
    } catch (e) {
      toast.error('Renewal reminder error: ' + e.message);
      return null;
    }
  };

  const exportLedgerToExcel = () => {
    try {
      window.location.href = '/api/license/ledger/export/excel';
      toast.success('Exporting Client Ledger to Excel (.xlsx)…');
    } catch (e) {
      toast.error('Excel export failed: ' + e.message);
    }
  };

  const downloadDirectKeyFile = (keyContent) => {
    try {
      const content = keyContent || license?.licenseKey;
      if (!content || content === 'EMERGENCY_GRACE_ACTIVE') {
        toast.error('No valid license key available to download');
        return;
      }
      const blob = new Blob([content.trim()], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'license.key';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success('Saved "license.key" file (1-Click USB drop ready)');
    } catch (e) {
      toast.error('Key download failed: ' + e.message);
    }
  };

  const downloadPdfCertificate = async (payloadOrLedgerId) => {
    try {
      toast.loading('Generating Official High-Res PDF Certificate…', { id: 'pdf-cert' });
      let res;

      if (typeof payloadOrLedgerId === 'string') {
        // Specific ledger ID
        res = await fetch(`/api/license/ledger/${encodeURIComponent(payloadOrLedgerId)}/certificate/pdf`);
      } else if (payloadOrLedgerId && payloadOrLedgerId.licenseKey) {
        // Direct generation payload
        res = await fetch('/api/license/certificate/pdf', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payloadOrLedgerId)
        });
      } else {
        // Active machine license
        res = await fetch('/api/license/certificate/active/pdf');
      }

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Server could not render PDF certificate');
      }

      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      const cleanName = (payloadOrLedgerId?.clientName || payloadOrLedgerId?.client || 'BusySync').replace(/[^a-zA-Z0-9_-]/g, '_');
      a.download = `BusySync_License_Certificate_${cleanName}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(blobUrl);
      toast.success('Official PDF Certificate downloaded!', { id: 'pdf-cert' });
    } catch (e) {
      toast.error('Certificate failed: ' + e.message, { id: 'pdf-cert' });
    }
  };

  const activateLicense = async (licenseKey) => {
    if (!licenseKey || !licenseKey.trim()) {
      toast.error('Please enter a valid license key');
      return { success: false, error: 'License key is empty' };
    }

    try {
      let res = await fetch('/api/license/activate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ licenseKey: licenseKey.trim() })
      }).catch(() => null);

      if (!res || !res.ok) {
        const host = window.location.hostname || 'localhost';
        res = await fetch(`http://${host}:3001/api/license/activate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ licenseKey: licenseKey.trim() })
        }).catch(() => null);
      }

      if (res && res.ok) {
        const data = await res.json().catch(() => ({}));
        if (data.success) {
          toast.success(data.message || 'System unlocked and activated successfully!');
          setLicense(prev => ({
            ...prev,
            isLicensed: true,
            status: 'ACTIVE',
            licenseKey: licenseKey.trim(),
            clientName: data.license?.client || prev?.clientName,
            expiryDate: data.license?.expires || prev?.expiryDate,
            daysRemaining: data.daysRemaining || prev?.daysRemaining
          }));
          setIsLocked(false);
          await fetchLicenseStatus();
          await fetchLedger();
          return { success: true, data };
        } else {
          const errorMsg = data.error || data.message || 'Activation failed';
          toast.error(errorMsg);
          return { success: false, error: errorMsg, reason: data.reason };
        }
      } else {
        const errData = res ? await res.json().catch(() => ({})) : {};
        const errorMsg = errData.error || errData.message || 'Could not reach license verification server';
        toast.error(errorMsg);
        return { success: false, error: errorMsg };
      }
    } catch (err) {
      toast.error(`Activation request failed: ${err.message}`);
      return { success: false, error: err.message };
    }
  };

  const lockSystem = async () => {
    try {
      let res = await fetch('/api/license/lock', { method: 'POST' }).catch(() => null);
      if (!res || !res.ok) {
        const host = window.location.hostname || 'localhost';
        res = await fetch(`http://${host}:3001/api/license/lock`, { method: 'POST' }).catch(() => null);
      }
      toast('System locked for testing.', { icon: '🔒' });
    } catch (err) {
      toast.error(`Lock failed: ${err.message}`);
    }
  };

  const restoreDefaultLicense = async () => {
    try {
      let res = await fetch('/api/license/restore-default', { method: 'POST' }).catch(() => null);
      if (!res || !res.ok) {
        const host = window.location.hostname || 'localhost';
        res = await fetch(`http://${host}:3001/api/license/restore-default`, { method: 'POST' }).catch(() => null);
      }
      setLicense({
        isLicensed: true,
        status: 'ACTIVE',
        hwid: DEFAULT_SYSTEM_HWID,
        licenseKey: DEFAULT_LICENSE_KEY,
        clientName: 'Shubham Krushi Kendra (Licensed Machine)',
        expiryDate: '2028-12-31',
        daysRemaining: 815,
        licenseType: 'ENTERPRISE',
        disabledFeatures: []
      });
      setIsLocked(false);
      toast.success('Master developer license restored!');
      await fetchLicenseStatus();
    } catch (err) {
      toast.error(`Restore failed: ${err.message}`);
    }
  };

  const isFeatureDisabled = (featureId) => {
    return disabledFeatures.includes(featureId);
  };

  return (
    <LicenseContext.Provider
      value={{
        license,
        loading,
        hwid,
        isLocked,
        disabledFeatures,
        systemFeatures,
        graceStatus,
        licenseTiers,
        licenseLedger,
        ledgerAnalytics,
        seatsData,
        clockStatus,
        securityInfo,
        fetchSeats,
        fetchSecurityInfo,
        releaseWorkstationSeat,
        resyncClockWatermark,
        activateGracePeriod,
        scanUsbKey,
        fetchLedger,
        renewLicense,
        revokeLedgerLicense,
        reinstateLedgerLicense,
        sendRenewalReminderWhatsApp,
        exportLedgerToExcel,
        downloadDirectKeyFile,
        downloadPdfCertificate,
        deleteLedgerLicense,
        sendLicenseWhatsApp,
        activateLicense,
        lockSystem,
        restoreDefaultLicense,
        isFeatureDisabled,
        refreshLicense: fetchLicenseStatus
      }}
    >
      {children}
    </LicenseContext.Provider>
  );
};

export const useLicense = () => {
  const context = useContext(LicenseContext);
  if (!context) {
    throw new Error('useLicense must be used within a LicenseProvider');
  }
  return context;
};
